# Import important libraries
import pandas
from pathlib import Path

# Get data pathing
dataPath = Path("data/CPSC4030_6030_data/GT")

# Find all the files with the patching pattern below
files = sorted(dataPath.glob("*/GT_FLD_*.csv"))

# Print the amount of files
print(f"GT Files: {len(files)}")

frames = []

# Loop through all csv files and store their data in frames.
for file in files:
    graphData = pandas.read_csv(file)

    graphData["cell_line"] = file.parent.name
    graphData["field"] = file.stem.replace("GT_", "")

    frames.append(graphData)

# Combines it all vertically
cells = pandas.concat(frames)

# Print observations.
print(f"total observations: {len(cells)}")
print(cells.head())
