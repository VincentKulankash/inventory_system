"""
logger.py
---------
Sets up rotating file logging for the app.
On startup, reads yesterday's log file (if it exists and has errors)
and emails a summary to the developer.

Configuration — add these to your .env file:
    MAIL_SENDER=youraddress@gmail.com
    MAIL_PASSWORD=your_gmail_app_password
    MAIL_RECIPIENT=youraddress@gmail.com   (can be same address)
"""

import logging
import os
import smtplib
import re
from datetime import date, timedelta
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from logging.handlers import TimedRotatingFileHandler

LOG_DIR = os.path.join(os.path.dirname(__file__), 'logs')
os.makedirs(LOG_DIR, exist_ok=True)

LOG_FILE = os.path.join(LOG_DIR, 'app.log')


def setup_logging(app):
    """
    Attach a rotating file handler to the Flask app logger.
    Rotates at midnight — one log file per day.
    Keeps 30 days of history.
    """
    handler = TimedRotatingFileHandler(
        LOG_FILE,
        when='midnight',
        interval=1,
        backupCount=30,
        encoding='utf-8'
    )
    handler.setLevel(logging.ERROR)
    formatter = logging.Formatter(
        '[%(asctime)s] %(levelname)s in %(module)s: %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )
    handler.setFormatter(formatter)

    # Attach to Flask's own logger and to the root logger
    app.logger.addHandler(handler)
    app.logger.setLevel(logging.ERROR)
    logging.getLogger().addHandler(handler)

    app.logger.info('Logging initialised — errors will be written to %s', LOG_FILE)


def _get_yesterday_log_path():
    """Return the path of yesterday's rotated log file, or None if it doesn't exist."""
    yesterday = (date.today() - timedelta(days=1)).strftime('%Y-%m-%d')
    # TimedRotatingFileHandler names backups as app.log.YYYY-MM-DD
    path = f'{LOG_FILE}.{yesterday}'
    return path if os.path.exists(path) else None


def _extract_errors(log_path):
    """Return a list of ERROR/CRITICAL lines from a log file."""
    errors = []
    with open(log_path, 'r', encoding='utf-8') as f:
        for line in f:
            if 'ERROR' in line or 'CRITICAL' in line:
                errors.append(line.rstrip())
    return errors


def send_startup_error_summary():
    """
    Called once on app startup.
    If yesterday's log has errors, emails a summary to MAIL_RECIPIENT.
    Silently skips if email is not configured or there are no errors.
    """
    sender    = os.environ.get('MAIL_SENDER', '').strip()
    password  = os.environ.get('MAIL_PASSWORD', '').strip()
    recipient = os.environ.get('MAIL_RECIPIENT', '').strip()

    if not sender or not password or not recipient:
        # Email not configured — skip silently
        return

    log_path = _get_yesterday_log_path()
    if not log_path:
        return  # No yesterday log, nothing to report

    errors = _extract_errors(log_path)
    if not errors:
        return  # No errors yesterday, no email needed

    yesterday_str = (date.today() - timedelta(days=1)).strftime('%Y-%m-%d')
    subject = f'[Inventory System] {len(errors)} error(s) on {yesterday_str}'
    body_lines = [
        f'The Inventory System logged {len(errors)} error(s) on {yesterday_str}.',
        '',
        'ERRORS:',
        '-------',
    ] + errors + [
        '',
        'Full log file: ' + log_path,
        '',
        '-- Inventory System auto-mailer'
    ]
    body = '\n'.join(body_lines)

    try:
        msg = MIMEMultipart()
        msg['From']    = sender
        msg['To']      = recipient
        msg['Subject'] = subject
        msg.attach(MIMEText(body, 'plain'))

        with smtplib.SMTP_SSL('smtp.gmail.com', 465) as server:
            server.login(sender, password)
            server.sendmail(sender, recipient, msg.as_string())

        print(f'[Startup] Error summary emailed — {len(errors)} error(s) from {yesterday_str}.')
    except Exception as e:
        # Never let email failure crash the app
        print(f'[Startup] Could not send error summary email: {e}')