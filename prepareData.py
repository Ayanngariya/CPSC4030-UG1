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

# Count observations marked as divisions
cells["division"] = cells["IS_DIVISION"].astype(str).str.lower().isin(["true", "1", "1.0"])

# Create the columns
threeColumnGroup = ["cell_line", "field", "track_id"]
# Aggregate values for each track
tracks = cells.groupby(threeColumnGroup, as_index = False).agg(duration_frames = ("frame_t", "nunique"), avg_displacement=("DISPLACEMENT", "mean"), observations = ("cell_id", "size"), divisions=("division", "sum"), valid_steps=("DISPLACEMENT", "count"))

# Start preparing bar chart
cellAVG = cells.groupby("cell_line", as_index = False).agg(avg_displacement=("DISPLACEMENT", "mean"))

# Summarize each recording field, including any empty files
fieldRows = []
for file, graphData in zip(files, frames):
    counts = graphData.groupby("frame_t")["cell_id"].nunique().sort_index()
    movement = graphData[graphData["DISPLACEMENT"].notna() &
                         graphData["DELTA_X"].notna() & graphData["DELTA_Y"].notna() &
                         (graphData["frame_t_plus_1"] == graphData["frame_t"] + 1)]
    frameMovement = movement.groupby("frame_t").agg(dx=("DELTA_X", "mean"), dy=("DELTA_Y", "mean"), steps=("DISPLACEMENT", "size"))
    # Look for shared movement among at least 10 recorded steps
    frameMovement = frameMovement[frameMovement["steps"] >= 10].copy()
    frameMovement["shift"] = (frameMovement["dx"]**2 + frameMovement["dy"]**2)**0.5
    peak = frameMovement["shift"].idxmax() if not frameMovement.empty else None
    fieldRows.append({
        "cell_line": file.parent.name,
        "field": file.stem.replace("GT_", ""),
        "tracks": graphData["track_id"].nunique(),
        "observations": len(graphData),
        "frames": len(counts),
        "first_count": counts.iloc[0] if len(counts) else None,
        "last_count": counts.iloc[-1] if len(counts) else None,
        "peak_frame": peak,
        "peak_shift": frameMovement.loc[peak, "shift"] if peak is not None else None,
        "peak_steps": frameMovement.loc[peak, "steps"] if peak is not None else None
    })
fieldStats = pandas.DataFrame(fieldRows)

# Make a folder for our data
ourDataPath = Path("data/processed")
ourDataPath.mkdir(exist_ok=True)

# PREPARE LINE CHART
# Keep recorded links so branches can be followed without guessing
lineChartPositionColumns = ["cell_line", "field", "track_id", "frame_t", "position_x_t", "position_y_t", "cell_id", "PARENT_ID", "target_spot_id", "CHILD_IDS", "DAUGHTER_IDS"]
lineChartPosition = cells[lineChartPositionColumns]

# Export the data that was prepared
cellAVG.to_csv(ourDataPath / "cell_averages.csv", index = False)
tracks.to_csv(ourDataPath / "tracks.csv", index = False)
lineChartPosition.to_csv(ourDataPath / "positions.csv", index = False)
fieldStats.to_csv(ourDataPath / "field_stats.csv", index = False)