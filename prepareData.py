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

# PREPARE BAR CHART
cellAVG = cells.groupby("cell_line", as_index = False).agg(avg_displacement=("DISPLACEMENT", "mean"))

# Make a folder for our data
ourDataPath = Path("data/processed")
# Need exist_ok too prevent errors of folder/ dir existing
ourDataPath.mkdir(exist_ok=True)

# PREPARE LINE CHART
lineChartPositionColumns = ["cell_line", "field", "track_id", "frame_t", "position_x_t", "position_y_t"]
lineChartPosition = cells[lineChartPositionColumns]


# Export the data that was prepared
cellAVG.to_csv(ourDataPathataPath / "cell_averages.csv", index = False)
tracks.to_csv(ourDataPath / "tracks.csv", index = False)
lineChartPosition.to_csv(ourDataPath / "positions.csv", index = False)

print("Completed!")