#!/usr/bin/env python3
"""Deploy one static folder to Vercel through its REST API, with no CLI.

    VERCEL_TOKEN=... python3 scripts/deploy.py sites/dogtrail mungmap

The token is read from the environment and never written to a file. Static only: the folder
is uploaded as it is, with no build step.
"""
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request

TOKEN = os.environ.get("VERCEL_TOKEN", "").strip()
TEAM = os.environ.get("VERCEL_TEAM", "").strip()
BASE = "https://api.vercel.com"


def api(method, path, body=None, raw=None, extra_headers=None):
    url = BASE + path
    if TEAM and "teamId" not in path:
        url += ("&" if "?" in path else "?") + "teamId=" + TEAM
    data = None
    headers = {"Authorization": "Bearer " + TOKEN}
    if raw is not None:
        data = raw
        headers["Content-Type"] = "application/octet-stream"
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    if extra_headers:
        headers.update(extra_headers)
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=180) as response:
            return response.status, json.loads(response.read().decode() or "{}")
    except urllib.error.HTTPError as error:
        text = error.read().decode()
        try:
            return error.code, json.loads(text)
        except ValueError:
            return error.code, {"raw": text}


def ensure_project(name):
    status, result = api("GET", "/v9/projects/" + name)
    if status == 200:
        print("  project exists:", result.get("name"), result.get("id"))
        project = result
    else:
        status, result = api("POST", "/v9/projects", {"name": name, "framework": None, "publicSource": True})
        if status not in (200, 201):
            print("  project create failed", status, json.dumps(result)[:400])
            sys.exit(1)
        print("  project created:", result.get("name"), result.get("id"))
        project = result
    api("PATCH", "/v9/projects/" + project["id"], {
        "ssoProtection": None,
        "passwordProtection": None,
        "framework": None,
    })
    return project


def collect(root):
    files = []
    for dirpath, _dirnames, filenames in os.walk(root):
        for name in filenames:
            full = os.path.join(dirpath, name)
            relative = os.path.relpath(full, root).replace(os.sep, "/")
            if relative.startswith(".git/") or relative.startswith(".vercel/"):
                continue
            with open(full, "rb") as handle:
                files.append((relative, handle.read()))
    files.sort()
    return files


def upload(files):
    refs = []
    for relative, data in files:
        sha = hashlib.sha1(data).hexdigest()
        status, result = api("POST", "/v2/files", raw=data, extra_headers={
            "x-verify-sha": sha,
            "x-now-digest": sha,
            "Content-Length": str(len(data)),
        })
        if status not in (200, 201) or (result.get("sha") or sha) != sha:
            print("  upload failed", relative, status, json.dumps(result)[:300])
            sys.exit(1)
        refs.append({"file": relative, "sha": sha, "size": len(data)})
    print("  uploaded", len(refs), "files")
    return refs


def deploy(name, refs):
    status, result = api("POST", "/v13/deployments", {
        "name": name,
        "files": refs,
        "target": "production",
        "projectSettings": {
            "framework": None,
            "buildCommand": None,
            "outputDirectory": None,
            "installCommand": None,
            "devCommand": None,
        },
    })
    if status not in (200, 201):
        print("  deploy failed", status, json.dumps(result)[:600])
        sys.exit(1)
    print("  deployment", result.get("id"), result.get("url"))
    return result


def wait_ready(deployment_id, timeout=300):
    started = time.time()
    while time.time() - started < timeout:
        _status, result = api("GET", "/v13/deployments/" + deployment_id)
        state = result.get("readyState") or result.get("status")
        if state in ("READY", "ERROR", "CANCELED"):
            return state, result
        time.sleep(5)
    return "TIMEOUT", {}


def main():
    if not TOKEN:
        sys.exit("Set VERCEL_TOKEN first.")
    if len(sys.argv) < 3:
        sys.exit("Usage: python3 scripts/deploy.py <folder> <project name>")
    folder, name = sys.argv[1], sys.argv[2]
    root = os.path.abspath(folder)
    assert os.path.isdir(root), root
    print("==", folder, "->", name)
    files = collect(root)
    print("  files:", len(files))
    project = ensure_project(name)
    result = deploy(project["name"], upload(files))
    state, full = wait_ready(result["id"])
    print("  state:", state)
    print("  url:", result.get("url"))
    print("  alias:", full.get("alias") or result.get("alias"))
    print(json.dumps({"project": project["name"], "state": state, "url": result.get("url"),
                      "alias": full.get("alias") or result.get("alias")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
