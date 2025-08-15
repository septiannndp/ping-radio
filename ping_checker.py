#!/usr/bin/env python3
import os
import subprocess
import csv
from datetime import datetime

import firebase_admin
from firebase_admin import credentials, db

# —– Initialize Firebase Admin SDK —– 
if not firebase_admin._apps:
    cred_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "serviceAccountKey.json")
    cred = credentials.Certificate(cred_path)
    firebase_admin.initialize_app(cred, {
        "databaseURL": "https://ping-radio-default-rtdb.firebaseio.com/"
    })

def check_ping(host: str, count: int = 1, timeout: int = 1) -> bool:
    """
    Ping the given host once and return True if any packet gets through.
    """
    param = "-c" if os.name != "nt" else "-n"
    cmd = ["ping", param, str(count), "-W", str(timeout), host]
    try:
        subprocess.check_output(cmd, stderr=subprocess.DEVNULL)
        return True
    except subprocess.CalledProcessError:
        return False

def log_ping_result(host: str, status: str, node: str = "ping_results"):
    """
    Push a human‑readable line into Firebase RTDB under /ping_results.
    Format:
      Time Stamp: <ISO>, IP: <host>, Status:  UP/DOWN
    """
    timestamp = datetime.utcnow().isoformat() + "Z"
    line = f"Time Stamp: {timestamp}, IP: {host}, Status:  {status.upper()}"
    ref = db.reference(node)
    ref.push(line)
    print(f"Pushed to Firebase: {line}")

def run_ping_process(ip_csv: str = "ip_list.csv"):
    """
    Read hosts from ip_csv and log each ping to Firebase.
    """
    with open(ip_csv, newline="") as f:
        ips = [row[0].strip() for row in csv.reader(f) if row]
    for host in ips:
        status = "UP" if check_ping(host) else "DOWN"
        log_ping_result(host, status)

if __name__ == "__main__":
    run_ping_process()
