import sys
from pathlib import Path

# Test the source tree, not whatever happens to be installed.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
