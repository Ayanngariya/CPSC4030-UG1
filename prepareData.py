# Import important libraries
import pandas
from pathlib import Path

# Get data pathing
dataPath = Path("data/CPSC4030_6030_data/GT")

# Find all the files with the patching pattern below
files = sorted(dataPath.glob("*/GT_FLD_*.csv"))

frames = []

# Loop through all csv files and store their data in frames.
for file in files:
    graphData = pandas.read_csv(file)

    graphData["cell_line"] = file.parent.name
    graphData["field"] = file.stem.replace("GT_", "")

    frames.append(graphData)

# Combines it all vertically in one table
cells = pandas.concat(frames, ignore_index=True)

# Create the columns
threeColumnGroup = ["cell_line", "field", "track_id"]
# Aggergate values ; count distinct frames, get mean displacement, show avg # of rows in each group.
tracks = cells.groupby(threeColumnGroup, as_index = False).agg(duration_frames = ("frame_t", "nunique"), avg_displacement=("DISPLACEMENT", "mean"), observations = ("cell_id", "size"))

# Start preparing bar chart
cellAVG = cells.groupby("cell_line", as_index = False).agg(avg_displacement=("DISPLACEMENT", "mean"))