
from flask import Flask, request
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
