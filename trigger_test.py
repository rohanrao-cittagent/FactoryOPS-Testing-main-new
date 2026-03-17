import requests
import uuid
import json

url = "http://localhost:8002/api/v1/rules"
payload = {
    "rule_type": "threshold",
    "rule_name": f"Dynamic-Email-Test-{uuid.uuid4().hex[:6]}",
    "description": "Testing dynamic email receipt based on login",
    "scope": "selected_devices",
    "device_ids": ["DEV-001"],
    "property": "power_source",
    "condition": ">",
    "threshold": 50.0,
    "notification_channels": ["email"],
    "created_by_email": "rohanshinde2223@gmail.com"
}
headers = {"Content-Type": "application/json"}

try:
    print(f"Triggering rule creation for: {payload['created_by_email']}...")
    response = requests.post(url, json=payload, headers=headers)
    
    with open("response_debug.txt", "w") as f:
        f.write(f"Status: {response.status_code}\n")
        f.write(f"Response Body:\n{response.text}\n")
        
    print(f"Status: {response.status_code}")
    print("Full response written to response_debug.txt")
except Exception as e:
    print(f"Error: {e}")
