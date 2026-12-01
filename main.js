d3.csv("data/processed/cell_averages.csv", d3.autoType).then(function(data) {
    drawBarChart(data);
});

function drawBarChart(data) {
    // Set Parameters
    const width = 500;
    const height = 260;

    // Create the SVG element in html class barchart. Viewbox is simply to resize depending on window
    const svg = d3.select("#barChart")
        .append("svg")
        .attr("width", width)
        .attr("height", height)
        .attr("viewBox", `0 0 ${width} ${height}`);

    // Prepare the x Axis and the calculations for it. 
    const xScale = d3.scaleLinear()
        .domain([0, d3.max(data, d => d.avg_displacement)])
        .range([110, 460])
        .nice();

    // categorical so not linear; 
    const yScale = d3.scaleBand()
        .domain(data.map(d => d.cell_line))
        .range([10, 210])
        .padding(0.2);

    // Select all rectangles and add corresponding attributes to them.
    svg.selectAll("rect")
        .data(data)
        .enter()
        .append("rect")
        .attr("x", xScale(0))
        .attr("y", d => yScale(d.cell_line))
        .attr("width", d => xScale(d.avg_displacement) - xScale(0))
        .attr("height", yScale.bandwidth())
        .attr("fill", "steelblue")
        .on("click", function(event, d) {
            filterCellLine(d.cell_line);
        });

    // Actual drawing of the axis
    svg.append("g")
        .attr("transform", "translate(0, 210)")
        .call(d3.axisBottom(xScale));

    svg.append("g")
        .attr("transform", "translate(110, 0)")
        .call(d3.axisLeft(yScale));

    // x-axis title
    svg.append("text")
        .attr("x", 285)
        .attr("y", 250)
        .attr("text-anchor", "middle")
        .text("Average displacement (pixels per step)");
}

let allTracks = [];
let allPositions = [];
let selectedTrack = null;
let selectedCellLine = null;

Promise.all([
    d3.csv("data/processed/tracks.csv", d3.autoType),
    d3.csv("data/processed/positions.csv", d3.autoType)
]).then(function(data) {
    allTracks = data[0];
    allPositions = data[1];

    selectedTrack = allTracks.find(d =>
        d.cell_line === "MCF10A" &&
        d.field === "FLD_111" &&
        d.track_id === 633
    );

    drawScatterPlot();

    if (selectedTrack) {
        drawLineChart(selectedTrack);
    }
});

function drawScatterPlot() {
    d3.select("#scatterPlot").html("");

    const width = 500;
    const height = 260;

    const svg = d3.select("#scatterPlot")
        .append("svg")
        .attr("width", width)
        .attr("height", height)
        .attr("viewBox", `0 0 ${width} ${height}`);

    // Remove tracks without valid plotting values
    const cleanData = allTracks.filter(d =>
        d.duration_frames > 0 &&
        Number.isFinite(d.avg_displacement)
    );

    // Filter by selected cell line
    const data = cleanData.filter(d =>
        selectedCellLine === null ||
        d.cell_line === selectedCellLine
    );

    // Create scales
    const xScale = d3.scaleLog()
        .domain([1, d3.max(cleanData, d => d.duration_frames)])
        .range([60, 470]);

    const yScale = d3.scaleLinear()
        .domain([0, d3.max(cleanData, d => d.avg_displacement)])
        .range([210, 20])
        .nice();

    // Draw the points
    svg.selectAll("circle")
        .data(data)
        .enter()
        .append("circle")
        .attr("cx", d => xScale(d.duration_frames))
        .attr("cy", d => yScale(d.avg_displacement))
        .attr("r", d => d === selectedTrack ? 5 : 2.5)
        .attr("fill", d => d === selectedTrack ? "darkorange" : "steelblue")
        .attr("opacity", d => d === selectedTrack ? 1 : 0.5)
        .on("click", function(event, d) {
            selectedTrack = d;

            svg.selectAll("circle")
                .attr("fill", "steelblue")
                .attr("r", 2.5)
                .attr("opacity", 0.5);

            d3.select(this)
                .attr("fill", "darkorange")
                .attr("r", 5)
                .attr("opacity", 1)
                .raise();

            drawLineChart(d);
        })
        .append("title")
        .text(d => `${d.cell_line} / ${d.field} / Track ${d.track_id}
Frames: ${d.duration_frames}
Mean displacement: ${d.avg_displacement.toFixed(2)}`);

    svg.selectAll("circle")
        .filter(d => d === selectedTrack)
        .raise();

    // Draw axes
    svg.append("g")
        .attr("transform", "translate(0, 210)")
        .call(d3.axisBottom(xScale));

    svg.append("g")
        .attr("transform", "translate(60, 0)")
        .call(d3.axisLeft(yScale));

    // Axis labels
    svg.append("text")
        .attr("x", 265)
        .attr("y", 250)
        .attr("text-anchor", "middle")
        .text("Track duration (frames, log scale)");

    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -115)
        .attr("y", 15)
        .attr("text-anchor", "middle")
        .text("Mean displacement (pixels/step)");

    d3.select("#scatterPlot")
        .append("p")
        .text(`${selectedCellLine || "All cell lines"} - ${data.length} plotted tracks`);
}

function drawLineChart(track) {
    d3.select("#lineChart").html("");

    // Find observations belonging to the selected track
    const data = allPositions.filter(d =>
        d.cell_line === track.cell_line &&
        d.field === track.field &&
        d.track_id === track.track_id
    ).sort((a, b) => a.frame_t - b.frame_t);

    // Display selected track information
    const fieldCount = allTracks.filter(d =>
        d.cell_line === track.cell_line &&
        d.field === track.field
    ).length;

    d3.select("#lineChart")
        .append("p")
        .text(`${track.cell_line} / ${track.field} / Track ${track.track_id}
        - ${track.duration_frames} frames - ${fieldCount} track groups in field`);

    // Avoid connecting multiple cells in the same frame
    if (track.observations !== track.duration_frames) {
        d3.select("#lineChart")
            .append("p")
            .text("This track contains multiple observations per frame. Select another track.");
        return;
    }

    const values = data.flatMap(d =>
        [d.position_x_t, d.position_y_t]
    ).filter(Number.isFinite);

    if (data.length < 2 || values.length === 0) {
        d3.select("#lineChart")
            .append("p")
            .text("Not enough position data to draw a line.");
        return;
    }

    const width = 800;
    const height = 300;

    const svg = d3.select("#lineChart")
        .append("svg")
        .attr("width", width)
        .attr("height", height)
        .attr("viewBox", `0 0 ${width} ${height}`);

    // Create scales
    const xScale = d3.scaleLinear()
        .domain(d3.extent(data, d => d.frame_t))
        .range([70, 760]);

    const yScale = d3.scaleLinear()
        .domain(d3.extent(values))
        .range([250, 20])
        .nice();

    // Create the X position line
    const xLine = d3.line()
        .defined(d => Number.isFinite(d.position_x_t))
        .x(d => xScale(d.frame_t))
        .y(d => yScale(d.position_x_t));

    // Create the Y position line
    const yLine = d3.line()
        .defined(d => Number.isFinite(d.position_y_t))
        .x(d => xScale(d.frame_t))
        .y(d => yScale(d.position_y_t));

    // Draw both lines
    svg.append("path")
        .datum(data)
        .attr("d", xLine)
        .attr("fill", "none")
        .attr("stroke", "steelblue");

    svg.append("path")
        .datum(data)
        .attr("d", yLine)
        .attr("fill", "none")
        .attr("stroke", "darkorange");

    // Draw axes
    svg.append("g")
        .attr("transform", "translate(0, 250)")
        .call(d3.axisBottom(xScale));

    svg.append("g")
        .attr("transform", "translate(70, 0)")
        .call(d3.axisLeft(yScale));

    // Axis labels
    svg.append("text")
        .attr("x", 415)
        .attr("y", 290)
        .attr("text-anchor", "middle")
        .text("Frame");

    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -135)
        .attr("y", 20)
        .attr("text-anchor", "middle")
        .text("Position (pixels)");

    // Simple legend
    svg.append("text")
        .attr("x", 620)
        .attr("y", 15)
        .attr("fill", "steelblue")
        .text("X position");

    svg.append("text")
        .attr("x", 710)
        .attr("y", 15)
        .attr("fill", "darkorange")
        .text("Y position");
}

function filterCellLine(cellLine) {
    if (allTracks.length === 0) {
        return;
    }

    if (selectedCellLine === cellLine) {
        selectedCellLine = null;
    } else {
        selectedCellLine = cellLine;
    }

    d3.select("#barChart").selectAll("rect")
        .attr("fill", d =>
            d.cell_line === selectedCellLine ? "darkorange" : "steelblue"
        );

    selectedTrack = null;

    drawScatterPlot();

    d3.select("#lineChart")
        .html("Select a track from the scatterplot.");
}