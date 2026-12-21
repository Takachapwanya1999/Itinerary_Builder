#!/bin/bash
set -eu
cd /opt/chap-travel
chmod 700 backup.sh monitor.py
for job in backup monitor; do
  if [ "$job" = backup ]; then
    command=/opt/chap-travel/backup.sh
    interval='*-*-* 01:15:00 UTC'
    timeout=1800
  else
    command=/opt/chap-travel/monitor.py
    interval='*-*-* *:0/5:00 UTC'
    timeout=90
  fi
  cat > "/etc/systemd/system/chap-travel-$job.service" <<UNIT
[Unit]
Description=Chap Travel $job
After=network-online.target docker.service
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=/opt/chap-travel
UMask=0077
ExecStart=$command
TimeoutStartSec=$timeout
UNIT
  cat > "/etc/systemd/system/chap-travel-$job.timer" <<UNIT
[Unit]
Description=Scheduled Chap Travel $job

[Timer]
OnCalendar=$interval
Persistent=true
AccuracySec=15s

[Install]
WantedBy=timers.target
UNIT
done
systemctl daemon-reload
systemctl enable --now chap-travel-backup.timer chap-travel-monitor.timer
systemctl list-timers 'chap-travel-*' --no-pager