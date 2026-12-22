#!/usr/bin/env python3
"""Host-local checks. Only predefined failure labels enter logs or email."""
import json, os, re, shutil, socket, ssl, subprocess, sys, time
from pathlib import Path
from urllib.request import urlopen, Request

host="travel.chaptech.tech"
base="https://"+host
state=Path("/var/lib/chap-travel/monitor.json")
os.umask(0o077)
state.parent.mkdir(exist_ok=True)
previous=json.loads(state.read_text()) if state.exists() else {}
issues=[]
def check(label,fn):
    try:
        if not fn():
            issues.append(label)
    except Exception:
        issues.append(label)
def probe(path,expected):
    with urlopen(base+path,timeout=12) as res:
        return res.status==200 and res.url==base+path and expected in res.read(160000)
def cert():
    with socket.create_connection((host,443),timeout=8) as conn:
        with ssl.create_default_context().wrap_socket(conn,server_hostname=host) as tls:
            return ssl.cert_time_to_seconds(tls.getpeercert()['notAfter'])-time.time()>1209600
def recent():
    result=subprocess.run(["docker","logs","--since=6m","--tail=500","chap-travel-itinerary-builder-8spwg5-app-1"],capture_output=True,timeout=10)
    return not result.returncode and not re.search(rb'Error:|notification failed|delivery failed|readiness check failed|unhandledRejection|uncaughtException',result.stderr+result.stdout,re.I)
check("HTTPS sign-in",lambda:probe("/signin",b"current-password"))
check("Database",lambda:probe("/api/health",b'"status":"ok"'))
check("TLS expiry",cert)
check("Disk",lambda:shutil.disk_usage("/").free>5*1024**3)
check("Backup age",lambda:time.time()-Path("/var/backups/chap-travel/last-verified").stat().st_mtime<36*3600)
check("Application error logs",recent)
config=dict(line.split('=',1) for line in Path('/opt/chap-travel/runtime.env').read_text().splitlines() if '=' in line)
ready=all(config.get(k) for k in ["RESEND_API_KEY","RESEND_FROM_EMAIL","ALERT_EMAIL"])
message=", ".join(issues) or "Healthy"
print(message,"| Notifications:", "enabled" if ready else "missing configuration")
now=time.time()
notified=previous.get("notified",[])
when=previous.get("when",0)
if ready and (notified!=issues or (issues and now-when>=21600)):
    payload={"from":config["RESEND_FROM_EMAIL"],"to":[config["ALERT_EMAIL"]],"subject":"Chap Travel · "+("Check failed" if issues else "Recovered"),"text":host+" · "+message}
    request=Request("https://api.resend.com/emails",data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+config["RESEND_API_KEY"],"Content-Type":"application/json","User-Agent":"ChapTravel-Monitor/1"})
    try:
        with urlopen(request,timeout=12) as res:
            if res.status in (200,201,202):
                notified,when=issues,now
    except Exception:
        print("Alert delivery failed",file=sys.stderr)
        issues.append("Email alert")
tmp=state.with_suffix(".tmp")
tmp.write_text(json.dumps(dict(checked=now,issues=issues,notified=notified,when=when)))
tmp.replace(state)
sys.exit(int(bool(issues)))