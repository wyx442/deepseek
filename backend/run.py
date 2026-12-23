import os
import sys

import uvicorn

if __name__ == "__main__":
    host = os.environ.get("BACKEND_HOST", "127.0.0.1")
    port = int(os.environ.get("BACKEND_PORT", "8000"))
    reload_enabled = os.environ.get("BACKEND_RELOAD", "0") == "1"
    try:
        uvicorn.run("app.main:app", host=host, port=port, reload=reload_enabled, log_level="info")
    except KeyboardInterrupt:
        sys.exit(0)
