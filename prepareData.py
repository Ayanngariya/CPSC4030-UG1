# Import important libraries
import pandas
from pathlib import Path

# Get data pathing
dataPath = Path("data/CPSC4030_6030_data/GT")

# Find all the files with the patching pattern below
files = sorted(dataPath.glob("*/GT_FLD_*.csv"))

# Print the amount of files and all the file names
print(f"GT Files: {len(files)}")

for file in files:
    print(file)