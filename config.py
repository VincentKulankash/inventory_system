import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL')
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    UPLOAD_FOLDER = 'static/uploads'
    MAX_CONTENT_LENGTH = 5 * 1024 * 1024
    SECRET_KEY = os.environ.get('SECRET_KEY')

    # ── Error email (optional) ──
    MAIL_SENDER    = os.environ.get('MAIL_SENDER')
    MAIL_PASSWORD  = os.environ.get('MAIL_PASSWORD')
    MAIL_RECIPIENT = os.environ.get('MAIL_RECIPIENT')

    # ── Reports auth ──
    REPORTS_PASSWORD_HASH = os.environ.get('REPORTS_PASSWORD_HASH')
    RECOVERY_PIN_HASH     = os.environ.get('RECOVERY_PIN_HASH')
    SESSION_COOKIE_NAME   = 'inv_session'
    PERMANENT_SESSION_LIFETIME = 10800  # 3 hours in seconds