import subprocess
import sys
import uuid
import re
from datetime import datetime, timezone
from pathlib import Path

from supabase import create_client

import config

REPOSITORY_DIR = Path("/opt/isdlab-attendance")
PI_CODE_DIR = REPOSITORY_DIR / "raspberryPi-code"
VENV_PIP = REPOSITORY_DIR / "venv" / "bin" / "pip"
COMMAND_TABLE = "device_update_commands"


def run(command):
    result = subprocess.run(
        command,
        cwd=REPOSITORY_DIR,
        check=False,
        timeout=600,
        capture_output=True,
        text=True,
    )
    if result.returncode:
        detail = (result.stderr or result.stdout).strip()
        detail = re.sub(r"(https?://)[^/@\s]+@", r"\1[REDACTED]@", detail)
        command_name = Path(command[0]).name
        message = f"{command_name} failed with exit status {result.returncode}"
        if detail:
            message += f": {detail[:800]}"
        raise RuntimeError(message)


def update_command(client, command_id, values):
    result = (
        client.table(COMMAND_TABLE)
        .update(values)
        .eq("id", command_id)
        .execute()
    )
    if not result.data:
        raise RuntimeError(f"Update command {command_id} no longer exists.")


def main():
    if len(sys.argv) != 2:
        raise ValueError("A device update command UUID is required.")

    command_id = str(uuid.UUID(sys.argv[1]))
    client = create_client(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY)
    claimed = (
        client.table(COMMAND_TABLE)
        .update({
            "status": "running",
            "started_at": datetime.now(timezone.utc).isoformat(),
            "message": "Updating Raspberry Pi software.",
        })
        .eq("id", command_id)
        .eq("status", "requested")
        .execute()
    )
    if not claimed.data:
        print(f"[UPDATE] Command {command_id} has already been handled.")
        return

    try:
        run(["git", "-C", str(REPOSITORY_DIR), "fetch", "--prune", "origin"])
        run(["git", "-C", str(REPOSITORY_DIR), "pull", "--ff-only", "origin", "main"])
        run([
            str(VENV_PIP),
            "install",
            "--upgrade",
            "-r",
            str(PI_CODE_DIR / "requirements.txt"),
        ])
        run([
            "install",
            "-m",
            "644",
            str(PI_CODE_DIR / "rfid-attendance.service"),
            "/etc/systemd/system/rfid-attendance.service",
        ])
        run([
            "install",
            "-m",
            "644",
            str(PI_CODE_DIR / "rfid-attendance-update@.service"),
            "/etc/systemd/system/rfid-attendance-update@.service",
        ])
        run(["systemctl", "daemon-reload"])
        run(["systemctl", "restart", "rfid-attendance.service"])

        commit = subprocess.check_output(
            ["git", "-C", str(REPOSITORY_DIR), "rev-parse", "--short", "HEAD"],
            text=True,
            timeout=15,
        ).strip()
        update_command(client, command_id, {
            "status": "succeeded",
            "finished_at": datetime.now(timezone.utc).isoformat(),
            "message": f"Updated to commit {commit}.",
        })
        print(f"[UPDATE] Completed at commit {commit}.")
    except Exception as error:
        update_command(client, command_id, {
            "status": "failed",
            "finished_at": datetime.now(timezone.utc).isoformat(),
            "message": str(error)[:1000],
        })
        raise


if __name__ == "__main__":
    main()
