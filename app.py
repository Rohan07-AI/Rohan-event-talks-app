from flask import Flask, jsonify, render_template, request
import requests
import xml.etree.ElementTree as ET
import re
import html
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)

# In-memory cache for parsed release notes
cache = {
    "data": None,
    "last_updated": None
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def strip_html(html_text):
    """Clean HTML and format it into plain text suitable for a tweet."""
    if not html_text:
        return ""
    # Replace block elements with newlines first to preserve paragraph breaks
    text = re.sub(r'</?(p|div|h\d|li|ul|ol|br)>', '\n', html_text)
    # Strip all other HTML tags
    text = re.sub(r'<[^>]+>', '', text)
    # Decode HTML entities
    text = html.unescape(text)
    # Normalize whitespace: replace multiple spaces/tabs with single space, multiple newlines with single
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'\n\s*\n', '\n', text)
    return text.strip()

def parse_release_notes():
    """Fetch the XML feed and parse it into structured individual updates."""
    logger.info(f"Fetching release notes from {FEED_URL}")
    response = requests.get(FEED_URL, timeout=15)
    response.raise_for_status()
    
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    entries = root.findall('atom:entry', ns)
    
    parsed_updates = []
    
    for entry in entries:
        # Extract title (which represents the date, e.g., "June 15, 2026")
        title_el = entry.find('atom:title', ns)
        date_str = title_el.text.strip() if title_el is not None else "Unknown Date"
        
        # Extract updated ISO timestamp
        updated_el = entry.find('atom:updated', ns)
        updated_iso = updated_el.text.strip() if updated_el is not None else ""
        
        # Extract permanent link
        link_el = entry.find("atom:link[@rel='alternate']", ns)
        link = link_el.attrib['href'] if link_el is not None else ""
        
        # Extract content
        content_el = entry.find('atom:content', ns)
        
        if content_el is not None and content_el.text:
            content_html = content_el.text
            # Split the content by the <h3> tag which separates different updates in a single day
            parts = content_html.split('<h3>')
            
            # Process any text before the first <h3> (if any)
            first_part = parts[0].strip()
            if first_part:
                plain_text = strip_html(first_part)
                parsed_updates.append({
                    'id': f"{date_str.replace(' ', '_')}_0",
                    'date': date_str,
                    'date_iso': updated_iso,
                    'category': 'General',
                    'html': first_part,
                    'text': plain_text,
                    'link': link
                })
                
            # Process parts starting with <h3>
            for idx, part in enumerate(parts[1:], start=1):
                if '</h3>' in part:
                    category, html_body = part.split('</h3>', 1)
                    category = category.strip()
                    html_body = html_body.strip()
                    plain_text = strip_html(html_body)
                    
                    parsed_updates.append({
                        'id': f"{date_str.replace(' ', '_')}_{idx}",
                        'date': date_str,
                        'date_iso': updated_iso,
                        'category': category,
                        'html': html_body,
                        'text': plain_text,
                        'link': link
                    })
                else:
                    plain_text = strip_html(part)
                    parsed_updates.append({
                        'id': f"{date_str.replace(' ', '_')}_{idx}",
                        'date': date_str,
                        'date_iso': updated_iso,
                        'category': 'General',
                        'html': part.strip(),
                        'text': plain_text,
                        'link': link
                    })
        else:
            # Entry has no content element
            parsed_updates.append({
                'id': f"{date_str.replace(' ', '_')}_empty",
                'date': date_str,
                'date_iso': updated_iso,
                'category': 'General',
                'html': '<p>No content provided.</p>',
                'text': 'No content provided.',
                'link': link
            })
            
    return parsed_updates

@app.route('/')
def index():
    """Serve the main frontend application."""
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    """API endpoint to get BigQuery release notes. Supports ?refresh=true."""
    refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if cache['data'] is None or refresh:
        try:
            updates = parse_release_notes()
            cache['data'] = updates
            import datetime
            cache['last_updated'] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            return jsonify({
                "success": True,
                "count": len(updates),
                "last_updated": cache['last_updated'],
                "updates": updates
            })
        except Exception as e:
            logger.error(f"Error fetching/parsing feed: {e}", exc_info=True)
            # Fallback to cache if available on error
            if cache['data'] is not None:
                return jsonify({
                    "success": False,
                    "error": str(e),
                    "note": "Returned stale cache data due to error",
                    "count": len(cache['data']),
                    "last_updated": cache['last_updated'],
                    "updates": cache['data']
                }), 500
            return jsonify({
                "success": False,
                "error": str(e)
            }), 500
            
    return jsonify({
        "success": True,
        "count": len(cache['data']),
        "last_updated": cache['last_updated'],
        "updates": cache['data']
    })

if __name__ == '__main__':
    # Running locally
    app.run(host='127.0.0.1', port=5000, debug=True)
