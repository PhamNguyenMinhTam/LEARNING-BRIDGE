import json
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "docs" / "api" / "postman"
root.mkdir(parents=True, exist_ok=True)
items = [
    ("CSRF initialization", "GET", "/auth/csrf", None, 200),
    ("Register synthetic parent", "POST", "/auth/register", {"email": "{{email}}", "password": "{{password}}", "displayName": "Synthetic Parent", "role": "PARENT"}, 201),
    ("Login", "POST", "/auth/login", {"email": "{{email}}", "password": "{{password}}"}, 200),
    ("Current account", "GET", "/auth/me", None, 200),
    ("Logout", "POST", "/auth/logout", None, 200),
    ("Create child", "POST", "/children", {"displayName": "Synthetic Child", "guardianDeclaration": True}, 201),
    ("List authorized children", "GET", "/children", None, 200),
    ("Get child", "GET", "/children/{{childId}}", None, 200),
    ("Update child", "PATCH", "/children/{{childId}}", {"displayName": "Synthetic Updated"}, 200),
    ("Archive child", "POST", "/children/{{childId}}/archive", None, 200),
    ("Invite specialist", "POST", "/children/{{childId}}/invitations", {"specialistId": "{{specialistId}}"}, 201),
    ("Incoming invitations", "GET", "/children/invitations/incoming", None, 200),
    ("Accept invitation", "POST", "/children/invitations/{{invitationId}}/accept", None, 200),
    ("Decline invitation", "POST", "/children/invitations/{{invitationId}}/decline", None, 200),
    ("Approve accepted invitation", "POST", "/children/invitations/{{invitationId}}/approve", None, 200),
    ("Cancel invitation", "POST", "/children/invitations/{{invitationId}}/cancel", None, 200),
    ("Access relationships and history", "GET", "/children/{{childId}}/access", None, 200),
    ("Revoke specialist access", "POST", "/children/{{childId}}/access/{{accessLinkId}}/revoke", None, 200),
    ("Unknown child is hidden", "GET", "/children/18446744073709551615", None, 404),
]
pre = """if (!['GET','HEAD','OPTIONS'].includes(pm.request.method)) { pm.sendRequest({url: pm.environment.get('baseUrl') + '/auth/csrf', method: 'GET', header: {'Origin': pm.environment.get('frontendOrigin')}}, (err, res) => { if (err || !res || res.code !== 200) throw new Error('CSRF bootstrap failed'); pm.environment.set('csrfToken', res.json().data.csrfToken); }); }"""
collection = {"info": {"name": "MINDORA Step 06", "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json", "description": "Use Postman's cookie jar. Set synthetic account credentials locally. Log in again as the appropriate actor; specialist acceptance requires final guardian approval."}, "event": [{"listen": "prerequest", "script": {"type": "text/javascript", "exec": [pre]}}], "item": []}
for name, method, path, body, expected in items:
    req = {"method": method, "header": [{"key": "Origin", "value": "{{frontendOrigin}}"}, {"key": "X-CSRF-Token", "value": "{{csrfToken}}"}], "url": {"raw": "{{baseUrl}}" + path, "host": ["{{baseUrl}}"], "path": path.strip("/").split("/")}}
    if body is not None:
        req["header"].append({"key": "Content-Type", "value": "application/json"})
        req["body"] = {"mode": "raw", "raw": json.dumps(body, indent=2)}
    test = f"pm.test('Expected status {expected}', () => pm.response.to.have.status({expected}));"
    if name == "Create child": test += " if (pm.response.code === 201) pm.environment.set('childId', pm.response.json().data.id);"
    if name == "Invite specialist": test += " if (pm.response.code === 201) { pm.environment.set('invitationId', pm.response.json().data.invitationId); pm.environment.set('accessLinkId', pm.response.json().data.invitationId); }"
    collection["item"].append({"name": name, "request": req, "event": [{"listen": "test", "script": {"type": "text/javascript", "exec": [test]}}]})
environment = {"name": "MINDORA local template", "values": [{"key": k, "value": v, "enabled": True} for k, v in [("baseUrl", "http://localhost:3000/api/v1"), ("frontendOrigin", "http://localhost:5173"), ("email", ""), ("password", ""), ("specialistId", ""), ("childId", ""), ("invitationId", ""), ("accessLinkId", ""), ("csrfToken", "")]], "_postman_variable_scope": "environment"}
(root / "mindora-step06.postman_collection.json").write_text(json.dumps(collection, indent=2) + "\n", encoding="utf-8")
(root / "mindora-local.postman_environment.json").write_text(json.dumps(environment, indent=2) + "\n", encoding="utf-8")
