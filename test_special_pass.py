import requests

url = "http://localhost:8001/api/v1/auth/signup"
payload = {
    "email": "weird_pass_test@example.com",
    "password": "Pass\"#$%^&*()_!",
    "name": "Weird User",
    "org_id": "WEIRD_ORG"
}

try:
    response = requests.post(url, json=payload)
    print(f"Status Code: {response.status_code}")
    print(f"Response: {response.text}")
except Exception as e:
    print(f"Error: {e}")
