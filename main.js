d3.csv("data/processed/cell_averages.csv", d3.autoType).then(function(data) {
    drawBarChart(data);
}).catch(error => {
    console.error(error);
    d3.select("#barChart").text("Could not load cell averages.");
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
        })
        .append("title")
        .text(d => `${d.cell_line}: ${d.avg_displacement.toFixed(2)} pixels/step`);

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
let allFields = [];
let selectedTrack = null;
let selectedCellLine = null;
let selectedField = "";
let durationScale = "log";
let chartView = "heatmap";
let selectedBin = null;

Promise.all([
    d3.csv("data/processed/tracks.csv", d3.autoType),
    d3.csv("data/processed/positions.csv", d3.autoType),
    d3.csv("data/processed/field_stats.csv", d3.autoType)
]).then(function(data) {
    allTracks = data[0];
    allPositions = data[1];
    allFields = data[2];
    d3.selectAll("#fieldSelect, #scaleSelect, #viewSelect, #trackSelect, #reset, #example").property("disabled", false);

    selectedTrack = allTracks.find(d =>
        d.cell_line === "MCF10A" &&
        d.field === "FLD_111" &&
        d.track_id === 633
    );

    updateFieldOptions();
    drawScatterPlot();

    if (selectedTrack) {
        drawLineChart(selectedTrack);
    }
}).catch(error => {
    console.error(error);
    d3.select("#scatterPlot").text("Could not load processed data. Run prepareData.py and refresh.");
});

// Use the cell line and field together because field names can repeat
function fieldKey(d) {
    return d.cell_line + "/" + d.field;
}

function trackKey(d) {
    return fieldKey(d) + "/" + d.track_id;
}

function updateFieldOptions() {
    const select = d3.select("#fieldSelect");
    select.html("");
    select.append("option").attr("value", "").text("All fields");

    const fields = [...new Set(allFields.filter(d =>
        selectedCellLine === null || d.cell_line === selectedCellLine
    ).map(fieldKey))];

    for (const field of fields) {
        select.append("option").attr("value", field).text(field);
    }
    select.property("value", selectedField);
}

function updateTrackOptions(data) {
    const select = d3.select("#trackSelect");
    select.html("");
    select.append("option").attr("value", "").text("Select a track");
    select.selectAll("option.track")
        .data(data)
        .enter()
        .append("option")
        .attr("class", "track")
        .attr("value", trackKey)
        .text(d => fieldKey(d) + " / ID " + d.track_id);
    select.property("value", selectedTrack ? trackKey(selectedTrack) : "");
}

d3.select("#fieldSelect").on("change", function() {
    selectedField = this.value;
    selectedBin = null;
    selectedTrack = null;
    drawScatterPlot();
    d3.select("#lineChart").html("Click a heatmap bin, a scatterplot point, or choose a track.");
});

d3.select("#scaleSelect").on("change", function() {
    durationScale = this.value;
    selectedBin = null;
    drawScatterPlot();
});

d3.select("#viewSelect").on("change", function() {
    chartView = this.value;
    selectedBin = null;
    drawScatterPlot();
});

d3.select("#backToHeatmap").on("click", function() {
    chartView = "heatmap";
    selectedBin = null;
    drawScatterPlot();
});

d3.select("#trackSelect").on("change", function() {
    const track = allTracks.find(d => trackKey(d) === this.value);
    if (track) {
        selectTrack(track);
    } else {
        selectedTrack = null;
        drawScatterPlot();
        d3.select("#lineChart").html("Click a heatmap bin, a scatterplot point, or choose a track.");
    }
});

// Restore the complete overview or demonstrate the original example.
function resetDashboard(showExample) {
    selectedCellLine = null;
    selectedField = "";
    durationScale = "log";
    chartView = "heatmap";
    selectedBin = null;
    selectedTrack = allTracks.find(d =>
        d.cell_line === "MCF10A" && d.field === "FLD_111" && d.track_id === 633
    ) || null;
    if (showExample && selectedTrack) {
        selectedCellLine = selectedTrack.cell_line;
        selectedField = fieldKey(selectedTrack);
    }
    d3.select("#scaleSelect").property("value", durationScale);
    d3.select("#barChart").selectAll("rect")
        .attr("fill", d => d.cell_line === selectedCellLine ? "darkorange" : "steelblue");
    updateFieldOptions();
    drawScatterPlot();
    if (selectedTrack) drawLineChart(selectedTrack);
}

d3.select("#reset").on("click", () => resetDashboard(false));
d3.select("#example").on("click", () => resetDashboard(true));

function selectTrack(track) {
    selectedTrack = track;
    if (chartView === "heatmap") {
        drawScatterPlot();
    }
    const circles = d3.select("#scatterPlot").selectAll("circle.trackPoint");
    circles.attr("fill", "steelblue").attr("r", 2.5).attr("opacity", 0.5);
    circles.filter(d => d === selectedTrack)
        .attr("fill", "darkorange")
        .attr("r", 5)
        .attr("opacity", 1)
        .raise();
    d3.select("#trackSelect").property("value", trackKey(track));
    drawLineChart(track);
}

function drawScatterPlot() {
    d3.select("#scatterPlot").html("");

    const width = 560;
    const height = 260;

    d3.select("#viewSelect").property("value", chartView);
    d3.select("#backToHeatmap").property("hidden", selectedBin === null);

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

    // Filter by selected cell line and recording field
    const matches = d => (selectedCellLine === null || d.cell_line === selectedCellLine) &&
        (selectedField === "" || fieldKey(d) === selectedField);
    const filteredData = cleanData.filter(matches);
    const matchingTracks = allTracks.filter(matches);
    const data = selectedBin ? selectedBin : filteredData;
    updateTrackOptions(selectedBin || matchingTracks);

    // Create scales; use the same domains for comparisons
    const xScale = (durationScale === "log" ? d3.scaleLog() : d3.scaleLinear())
        .domain([1, Math.max(2, d3.max(cleanData, d => d.duration_frames) || 2)])
        .range([60, 470]);

    const yScale = d3.scaleLinear()
        .domain([0, d3.max(cleanData, d => d.avg_displacement) || 1])
        .range([210, 20])
        .nice();

    // Zoom to the selected bin, keeping the chosen scale type.
    if (selectedBin) {
        const xExtent = d3.extent(data, d => d.duration_frames);
        const yExtent = d3.extent(data, d => d.avg_displacement);
        const xPad = Math.max(1, (xExtent[1] - xExtent[0]) * 0.15);
        const yPad = Math.max(0.5, (yExtent[1] - yExtent[0]) * 0.15);
        xScale.domain([Math.max(1, xExtent[0] - xPad), xExtent[1] + xPad]);
        yScale.domain([Math.max(0, yExtent[0] - yPad), yExtent[1] + yPad]);
    }

    if (chartView === "heatmap") {
        drawHeatmap(svg, data, cleanData, xScale, yScale);
    } else {
        // Draw the points
        svg.selectAll("circle.trackPoint")
            .data(data)
            .enter()
            .append("circle")
            .attr("class", "trackPoint")
            .attr("cx", d => xScale(d.duration_frames))
            .attr("cy", d => yScale(d.avg_displacement))
            .attr("r", d => d === selectedTrack ? 5 : 2.5)
            .attr("fill", d => d === selectedTrack ? "darkorange" : "steelblue")
            .attr("opacity", d => d === selectedTrack ? 1 : 0.5)
            .on("click", function(event, d) {
                selectTrack(d);
            })
            .append("title")
            .text(d => `${d.cell_line} / ${d.field} / Track ${d.track_id}
    Frames: ${d.duration_frames}
    Mean displacement: ${d.avg_displacement.toFixed(2)} pixels/step
    Division observations: ${d.divisions}`);

        svg.selectAll("circle.trackPoint").filter(d => d === selectedTrack).raise();
    }

    // Draw axes
    svg.append("g")
        .attr("transform", "translate(0, 210)")
        .call(d3.axisBottom(xScale).ticks(6, "~g"));

    svg.append("g")
        .attr("transform", "translate(60, 0)")
        .call(d3.axisLeft(yScale));

    // Axis labels
    svg.append("text")
        .attr("x", 265)
        .attr("y", 250)
        .attr("text-anchor", "middle")
        .text(`Track duration (frames, ${durationScale} scale)`);

    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -115)
        .attr("y", 15)
        .attr("text-anchor", "middle")
        .text("Mean displacement (pixels/step)");

    // Summary for the current filter (including tracks without plotted values)
    const validTracks = matchingTracks.filter(d => Number.isFinite(d.avg_displacement));
    const steps = d3.sum(validTracks, d => d.valid_steps);
    const movement = steps > 0 ?
        (d3.sum(validTracks, d => d.avg_displacement * d.valid_steps) / steps).toFixed(2) : "N/A";
    const divisions = d3.sum(matchingTracks, d => d.divisions);
    const observations = d3.sum(matchingTracks, d => d.observations);

    d3.select("#scatterPlot")
        .append("p")
        .text(`${selectedField || selectedCellLine || "All cell lines"} - ${selectedBin ? data.length + " tracks in selected bin; " : ""}${filteredData.length} plotted / ${matchingTracks.length} total tracks`);
    d3.select("#scatterPlot")
        .append("p")
        .text(`${observations.toLocaleString()} observations | Mean movement: ${movement} px/step | ${divisions} division observations`);

    const field = allFields.find(d => fieldKey(d) === selectedField);
    if (field) {
        const countText = field.frames ? `${field.frames} recorded frames | Cells in first / last recorded frame: ${field.first_count} / ${field.last_count}` : "No recorded observations in this field.";
        d3.select("#scatterPlot").append("p").text(countText);
        if (Number.isFinite(field.peak_shift)) {
            d3.select("#scatterPlot").append("p").text(`Peak shared movement: ${field.peak_shift.toFixed(2)} px at frame ${field.peak_frame} (${field.peak_steps} steps). Not proof of microscope movement.`);
        }
    }
}

// Density overview: group tracks into hexagonal bins and color by count.
function drawHeatmap(svg, data, cleanData, xScale, yScale) {
    const hexbin = d3.hexbin()
        .x(d => xScale(d.duration_frames))
        .y(d => yScale(d.avg_displacement))
        .radius(8);
    const bins = hexbin(data);

    // Keep the color scale fixed across filters for the same duration scale.
    const maximum = d3.max(hexbin(cleanData), d => d.length) || 1;
    const color = d3.scaleSequentialSqrt(d3.interpolateYlGnBu).domain([0, maximum]);
    svg.append("defs").append("clipPath").attr("id", "heatmapClip")
        .append("rect").attr("x", 60).attr("y", 20)
        .attr("width", 410).attr("height", 190);
    const plot = svg.append("g").attr("clip-path", "url(#heatmapClip)");

    plot.selectAll("path.bin")
        .data(bins)
        .enter()
        .append("path")
        .attr("class", "bin")
        .attr("d", hexbin.hexagon())
        .attr("transform", d => `translate(${d.x}, ${d.y})`)
        .attr("fill", d => color(d.length))
        .attr("stroke", d => d.includes(selectedTrack) ? "darkorange" : "#bbb")
        .attr("stroke-width", d => d.includes(selectedTrack) ? 2 : 0.25)
        .style("cursor", "pointer")
        .on("click", function(event, d) {
            selectedBin = Array.from(d);
            chartView = "scatter";
            if (!selectedBin.includes(selectedTrack)) {
                selectedTrack = null;
                d3.select("#lineChart").html("Select a track in this bin.");
            }
            drawScatterPlot();
        })
        .append("title")
        .text(d => `${d.length} tracks in bin
Observed duration: ${d3.min(d, t => t.duration_frames)}–${d3.max(d, t => t.duration_frames)} frames
Observed mean displacement: ${d3.min(d, t => t.avg_displacement).toFixed(2)}–${d3.max(d, t => t.avg_displacement).toFixed(2)} px/step
Click to explore individual tracks`);

    // Square-root color scale distinguishes small counts without losing dense bins.
    const legend = d3.scaleSqrt().domain([0, maximum]).range([210, 20]);
    // Count legend: darker color represents more tracks, not more displacement.
    for (let i = 0; i < 50; i++) {
        svg.append("rect").attr("class", "legendSwatch")
            .attr("x", 488).attr("y", 20 + i * 3.8)
            .attr("width", 12).attr("height", 4)
            .attr("fill", color(legend.invert(20 + i * 190 / 49)))
            .style("cursor", "default");
    }
    svg.append("g").attr("transform", "translate(500, 0)")
        .call(d3.axisRight(legend).ticks(4).tickFormat(d3.format("d")));
    svg.append("text").attr("x", 513).attr("y", 235)
        .attr("text-anchor", "middle").attr("font-size", 11).text("Tracks/bin");
}

// Follow recorded links to build paths through a branching track
function getTrackPaths(data) {
    const byId = new Map();
    const incoming = new Map();
    const parents = new Map();
    const hasChild = new Set();

    for (const row of data) {
        if (Number.isFinite(row.cell_id)) {
            byId.set(row.frame_t + "/" + row.cell_id, row);
        }
    }

    function addLink(parent, child) {
        if (!parent || !child || child.frame_t !== parent.frame_t + 1) return;
        const parentKey = parent.frame_t + "/" + parent.cell_id;
        const childKey = child.frame_t + "/" + child.cell_id;
        if (!incoming.has(childKey)) incoming.set(childKey, new Set());
        incoming.get(childKey).add(parentKey);
    }

    for (const row of byId.values()) {
        const parent = byId.get((row.frame_t - 1) + "/" + row.PARENT_ID);
        if (row.PARENT_ID !== -1) addLink(parent, row);

        // These columns can contain one ID or several semicolon-separated IDs.
        for (const value of [row.target_spot_id, row.CHILD_IDS, row.DAUGHTER_IDS]) {
            const ids = String(value ?? "").split(/[;,\s]+/);
            for (const id of ids) {
                if (id !== "" && Number.isFinite(Number(id)) && Number(id) >= 0) {
                    addLink(row, byId.get((row.frame_t + 1) + "/" + Number(id)));
                }
            }
        }
    }

    // Do not guess if two different parents are recorded for the same child.
    for (const [child, candidates] of incoming) {
        if (candidates.size === 1) {
            const parent = [...candidates][0];
            parents.set(child, parent);
            hasChild.add(parent);
        }
    }

    const paths = [];
    for (const [key, row] of byId) {
        if (hasChild.has(key)) continue;
        const path = [row];
        let current = key;
        while (parents.has(current)) {
            current = parents.get(current);
            path.push(byId.get(current));
        }
        if (path.length > 1) paths.push(path.reverse());
    }
    return paths.sort((a, b) => b.length - a.length);
}

function drawLineChart(track, branchIndex = 0) {
    d3.select("#lineChart").html("");

    // Find observations belonging to the selected track
    let data = allPositions.filter(d =>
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
        .text(`${track.cell_line} / ${track.field} / Track ${track.track_id} - ${track.duration_frames} distinct frames - ${fieldCount} track groups in field - ${track.divisions} division observations${Number.isFinite(track.avg_displacement) ? "" : " - no displacement value to plot"}`);

    // Avoid connecting multiple cells in the same frame
    if (track.observations !== track.duration_frames) {
        const branches = getTrackPaths(data);
        if (branches.length === 0) {
            d3.select("#lineChart").append("p")
                .text("No continuous recorded path is available for this track.");
            return;
        }

        const controls = d3.select("#lineChart").append("div").attr("class", "branchControls");
        controls.append("label").attr("for", "branchSelect").text("Linked path: ");
        const branchSelect = controls.append("select").attr("id", "branchSelect");
        for (let i = 0; i < branches.length; i++) {
            const path = branches[i];
            branchSelect.append("option").attr("value", i)
                .text(`Path ${i + 1} - ${path.length} observations (end ID ${path[path.length - 1].cell_id})`);
        }
        branchSelect.property("value", branchIndex).on("change", function() {
            drawLineChart(track, Number(this.value));
        });
        data = branches[branchIndex];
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

    // Hover to inspect the nearest recorded frame.
    const readout = d3.select("#lineChart").append("p")
        .text("Hover over the lines to inspect coordinates.");
    const guide = svg.append("line")
        .attr("y1", 20).attr("y2", 250)
        .attr("stroke", "#777").attr("stroke-dasharray", "3,3")
        .attr("visibility", "hidden");
    const nearest = d3.bisector(d => d.frame_t).center;
    svg.append("rect")
        .attr("x", 70).attr("y", 20)
        .attr("width", 690).attr("height", 230)
        .attr("fill", "transparent").style("cursor", "crosshair")
        .on("mousemove", function(event) {
            const frame = xScale.invert(d3.pointer(event, svg.node())[0]);
            const row = data[nearest(data, frame)];
            const format = v => Number.isFinite(v) ? v.toFixed(2) : "N/A";
            guide.attr("x1", xScale(row.frame_t)).attr("x2", xScale(row.frame_t))
                .attr("visibility", "visible");
            readout.text(`Frame ${row.frame_t} | X: ${format(row.position_x_t)} px | Y: ${format(row.position_y_t)} px`);
        })
        .on("mouseleave", function() {
            guide.attr("visibility", "hidden");
            readout.text("Hover over the lines to inspect coordinates.");
        });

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
    selectedField = "";
    selectedBin = null;
    updateFieldOptions();

    drawScatterPlot();

    d3.select("#lineChart")
        .html("Click a heatmap bin, a scatterplot point, or choose a track.");
}