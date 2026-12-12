export interface SampleProjectFile {
  id: string;
  filename: string;
  label: string;
  description: string;
  code: string;
}

export const SAMPLE_FILES: SampleProjectFile[] = [
  {
    id: 'sample_app',
    filename: 'sample_app.py',
    label: 'sample_app.py',
    description: 'Flask demo with SQLi, hardcoded secret, unsafe upload, and missing auth/rate limits',
    code: `from flask import Flask, request
import sqlite3

app = Flask(__name__)

app.secret_key = "demo-secret-key"


def get_database():
    return sqlite3.connect("users.db")


@app.route("/login", methods=["POST"])
def login():
    username = request.form.get("username")
    password = request.form.get("password")

    connection = get_database()
    cursor = connection.cursor()

    query = (
        f"SELECT * FROM users WHERE username = '{username}' "
        f"AND password = '{password}'"
    )

    cursor.execute(query)

    user = cursor.fetchone()
    connection.close()

    if user:
        return "Login successful"

    return "Invalid credentials"


@app.route("/admin", methods=["GET"])
def admin():
    return "Admin dashboard"


@app.route("/upload", methods=["POST"])
def upload():
    file = request.files["file"]
    file.save("uploads/" + file.filename)

    return "File uploaded"
`,
  },
  {
    id: 'hardened_flask',
    filename: 'hardened_app.py',
    label: 'hardened_app.py',
    description: 'Hardened Flask pattern with env secrets, parameterized SQL, auth & upload guards',
    code: `import os
import sqlite3
from flask import Flask, abort, request
from werkzeug.utils import secure_filename

app = Flask(__name__)
app.secret_key = os.environ.get("SOTERIA_SECRET_KEY", "")

ALLOWED_EXTENSIONS = {"png", "jpg", "pdf"}


def check_rate_limit():
    return True


def require_auth():
    return bool(request.headers.get("Authorization"))


def require_role(role):
    return role == "admin"


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def validate_file_size(file_obj):
    return file_obj is not None


@app.route("/login", methods=["POST"])
def login():
    if not check_rate_limit():
        abort(429)
    username = request.form.get("username", "")
    conn = sqlite3.connect("users.db")
    user = conn.execute(
        "SELECT id, username FROM users WHERE username = ?",
        (username,),
    ).fetchone()
    conn.close()
    return "OK" if user else "Unauthorized"


@app.route("/admin", methods=["GET"])
def admin():
    if not require_auth():
        abort(401)
    if not require_role("admin"):
        abort(403)
    return "Admin dashboard"


@app.route("/upload", methods=["POST"])
def upload():
    file_obj = request.files["file"]
    if not allowed_file(file_obj.filename):
        abort(400)
    if not validate_file_size(file_obj):
        abort(413)
    safe_name = secure_filename(file_obj.filename)
    file_obj.save(os.path.join("uploads", safe_name))
    return "Uploaded"
`,
  },
  {
    id: 'command_eval_demo',
    filename: 'ops_runner.py',
    label: 'ops_runner.py',
    description: 'DevOps utility exhibiting command injection and dynamic code execution risks',
    code: `import os
import subprocess
from flask import Flask, request

app = Flask(__name__)


@app.route("/run-diagnostic", methods=["POST"])
def run_diagnostic():
    target_host = request.form.get("host", "localhost")
    output = subprocess.check_output(f"ping -c 1 {target_host}", shell=True)
    return output


@app.route("/eval-rule", methods=["POST"])
def eval_rule():
    expr = request.form.get("expr", "1 + 1")
    result = eval(expr)
    return str(result)
`,
  },
];
