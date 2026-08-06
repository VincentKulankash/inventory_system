"""
setup_auth.py
─────────────
Run this once to set the reports password and recovery PIN.
Both are stored as bcrypt hashes in your .env file — the plain
text is never saved anywhere.

Usage:
    python setup_auth.py

Re-run any time you want to change the password or PIN.
"""

import os
import re
import sys
import getpass

try:
    from flask_bcrypt import generate_password_hash
except ImportError:
    print("flask-bcrypt is not installed. Run:  pip install flask-bcrypt")
    sys.exit(1)


ENV_PATH = os.path.join(os.path.dirname(__file__), '.env')


def update_env(key, value):
    """Write or update a single key in .env without touching other lines."""
    line = f'{key}={value}'

    if not os.path.exists(ENV_PATH):
        with open(ENV_PATH, 'w') as f:
            f.write(line + '\n')
        return

    with open(ENV_PATH, 'r') as f:
        content = f.read()

    pattern = re.compile(rf'^{re.escape(key)}=.*$', re.MULTILINE)
    if pattern.search(content):
        content = pattern.sub(line, content)
    else:
        content += ('\n' if not content.endswith('\n') else '') + line + '\n'

    with open(ENV_PATH, 'w') as f:
        f.write(content)


def prompt_password(label, min_len=6):
    while True:
        pw  = getpass.getpass(f'{label}: ')
        pw2 = getpass.getpass(f'Confirm {label}: ')
        if pw != pw2:
            print('  ✗ They do not match. Try again.\n')
            continue
        if len(pw) < min_len:
            print(f'  ✗ Must be at least {min_len} characters. Try again.\n')
            continue
        return pw


def main():
    print('\n━━━  Inventory System — Reports Auth Setup  ━━━\n')

    print('Step 1 of 2 — Set the reports password')
    print('  (This is what the owner types to view reports.)\n')
    password = prompt_password('Reports password', min_len=6)
    pw_hash  = generate_password_hash(password).decode('utf-8')
    update_env('REPORTS_PASSWORD_HASH', pw_hash)
    print('  ✓ Password saved.\n')

    print('Step 2 of 2 — Set the recovery PIN')
    print('  (Used to reset the password if forgotten.')
    print('   Numbers only, at least 4 digits. Write it down somewhere safe.)\n')
    pin      = prompt_password('Recovery PIN', min_len=4)
    pin_hash = generate_password_hash(pin).decode('utf-8')
    update_env('RECOVERY_PIN_HASH', pin_hash)
    print('  ✓ Recovery PIN saved.\n')

    print('━━━  Done!  ━━━')
    print('Restart the Flask app and reports will be password-protected.')
    print('To change the password later, just run this script again.\n')


if __name__ == '__main__':
    main()