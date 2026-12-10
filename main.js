
// GRAPH 1: Average displacement by cell line

function drawBarChart(data) {
    const width = 500;
    const height = 260;

    const svg = d3.select("#barChart")
        .append("svg")
        .attr("width", width)
        .attr("height", height)
        .attr("viewBox", `0 0 ${width} ${height}`);

    const xScale = d3.scaleLinear()
        .domain([0, d3.max(data, d => d.avg_displacement)])
        .range([110, 460])
        .nice();

    const yScale = d3.scaleBand()
        .domain(data.map(d => d.cell_line))
        .range([10, 210])
        .padding(0.2);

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

    svg.append("g")
        .attr("transform", "translate(0, 210)")
        .call(d3.axisBottom(xScale));

    svg.append("g")
        .attr("transform", "translate(110, 0)")
        .call(d3.axisLeft(yScale));

    svg.append("text")
        .attr("x", 285)
        .attr("y", 250)
        .attr("text-anchor", "middle")
        .text("Average displacement (pixels per step)");
}


// Store data and current selections

let allTracks = [];
let allPositions = [];
let allFields = [];
let cellAverages = [];

let selectedTrack = null;
let selectedCellLine = null;
let selectedField = "";
let durationScale = "log";
let chartView = "heatmap";
let selectedBin = null;


// Load processed CSV files

Promise.all([
    d3.csv("data/processed/tracks.csv", d3.autoType),
    d3.csv("data/processed/positions.csv", d3.autoType),
    d3.csv("data/processed/field_stats.csv", d3.autoType),
    d3.csv("data/processed/cell_averages.csv", d3.autoType)
]).then(function(data) {
    allTracks = data[0];
    allPositions = data[1];
    allFields = data[2];
    cellAverages = data[3];

    drawBarChart(cellAverages);
    showBarFinding();

    d3.selectAll(
        "#fieldSelect, #scaleSelect, #viewSelect, #trackSelect, #reset, #example"
    ).property("disabled", false);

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

    d3.select("#scatterPlot")
        .text("Could not load processed data. Run prepareData.py and refresh.");

    d3.select("#barFinding")
        .text("Movement comparison unavailable.");

    d3.select("#densityFinding")
        .text("Track patterns unavailable.");
});


// Format values without treating missing data as zero

function formatValue(value) {
    return Number.isFinite(value) ? value.toFixed(2) : "N/A";
}


// Finding for graph 1

function showBarFinding() {
    const ranked = cellAverages
        .filter(d => Number.isFinite(d.avg_displacement))
        .slice()
        .sort((a, b) => b.avg_displacement - a.avg_displacement);

    if (!ranked.length) {
        d3.select("#barFinding")
            .text("No valid displacement data.");
        return;
    }

    const high = ranked[0];
    const low = ranked[ranked.length - 1];

    const ratio = low.avg_displacement > 0
        ? ` (${(high.avg_displacement / low.avg_displacement).toFixed(2)} times as much)`
        : "";

    d3.select("#barFinding")
        .text(
            `Finding: ${high.cell_line} has the highest observed mean ` +
            `(${formatValue(high.avg_displacement)} px/step) and ` +
            `${low.cell_line} the lowest ` +
            `(${formatValue(low.avg_displacement)} px/step)${ratio}. ` +
            `This gives biologists a baseline for comparing movement across cell lines.`
        );
}


// Finding for graph 2

function showDensityFinding(data, isBin) {
    if (!data.length) {
        d3.select("#densityFinding")
            .text("No tracks with valid duration and displacement in this selection.");
        return;
    }

    const median = d3.median(data, d => d.avg_displacement);

    const inBand = data.filter(d =>
        d.avg_displacement >= 10 &&
        d.avg_displacement <= 20
    ).length;

    const percent = (100 * inBand / data.length).toFixed(1);
    const max = d3.max(data, d => d.avg_displacement);

    const scope = isBin ? "Selected bin" : "Current selection";

    let finding =
        `${scope}: ${percent}% of tracks (${inBand}/${data.length}) ` +
        `average 10–20 px/step; median ${formatValue(median)} px/step.`;

    // Compare shorter and longer tracks using median duration

    if (data.length >= 2) {
        const durationMedian = d3.median(data, d => d.duration_frames);

        const shorter = data.filter(d =>
            d.duration_frames <= durationMedian
        );

        const longer = data.filter(d =>
            d.duration_frames > durationMedian
        );

        if (shorter.length && longer.length) {
            const shortMax = d3.max(shorter, d => d.avg_displacement);
            const longMax = d3.max(longer, d => d.avg_displacement);

            finding +=
                ` Maximum mean displacement: ${formatValue(shortMax)} ` +
                `for tracks at or below ${durationMedian} frames ` +
                `vs. ${formatValue(longMax)} above it (px/step).`;
        } else {
            finding += ` Highest mean: ${formatValue(max)} px/step.`;
        }
    }

    finding +=
        " Explore high-displacement or unusual-duration tracks " +
        "to locate observations worth reviewing.";

    d3.select("#densityFinding").text(finding);
}


// Use cell line and field together because field names can repeat

function fieldKey(d) {
    return d.cell_line + "/" + d.field;
}

function trackKey(d) {
    return fieldKey(d) + "/" + d.track_id;
}


// Update recording field dropdown

function updateFieldOptions() {
    const select = d3.select("#fieldSelect");

    select.html("");

    select.append("option")
        .attr("value", "")
        .text("All fields");

    const fields = [...new Set(allFields.filter(d =>
        selectedCellLine === null ||
        d.cell_line === selectedCellLine
    ).map(fieldKey))];

    for (const field of fields) {
        select.append("option")
            .attr("value", field)
            .text(field);
    }

    select.property("value", selectedField);
}


// Update track dropdown

function updateTrackOptions(data) {
    const select = d3.select("#trackSelect");

    select.html("");

    select.append("option")
        .attr("value", "")
        .text("Select a track");

    select.selectAll("option.track")
        .data(data)
        .enter()
        .append("option")
        .attr("class", "track")
        .attr("value", trackKey)
        .text(d => fieldKey(d) + " / ID " + d.track_id);

    select.property(
        "value",
        selectedTrack ? trackKey(selectedTrack) : ""
    );
}


// Dropdown interactions

d3.select("#fieldSelect").on("change", function() {
    selectedField = this.value;
    selectedBin = null;
    selectedTrack = null;

    drawScatterPlot();

    d3.select("#lineChart")
        .html("Click a heatmap bin, a scatterplot point, or choose a track.");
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
    const track = allTracks.find(d =>
        trackKey(d) === this.value
    );

    if (track) {
        selectTrack(track);
    } else {
        selectedTrack = null;

        drawScatterPlot();

        d3.select("#lineChart")
            .html("Click a heatmap bin, a scatterplot point, or choose a track.");
    }
});


// Reset dashboard or show the original Milestone 2 example

function resetDashboard(showExample) {
    selectedCellLine = null;
    selectedField = "";
    durationScale = "log";
    chartView = "heatmap";
    selectedBin = null;

    selectedTrack = allTracks.find(d =>
        d.cell_line === "MCF10A" &&
        d.field === "FLD_111" &&
        d.track_id === 633
    ) || null;

    if (showExample && selectedTrack) {
        selectedCellLine = selectedTrack.cell_line;
        selectedField = fieldKey(selectedTrack);
    }

    d3.select("#scaleSelect")
        .property("value", durationScale);

    d3.select("#barChart")
        .selectAll("rect")
        .attr("fill", d =>
            d.cell_line === selectedCellLine
                ? "darkorange"
                : "steelblue"
        );

    updateFieldOptions();
    drawScatterPlot();

    if (selectedTrack) {
        drawLineChart(selectedTrack);
    } else {
        d3.select("#lineChart")
            .text("Choose a track to inspect its position.");
    }
}

d3.select("#reset")
    .on("click", () => resetDashboard(false));

d3.select("#example")
    .on("click", () => resetDashboard(true));


// Select an individual track

function selectTrack(track) {
    selectedTrack = track;

    if (chartView === "heatmap") {
        drawScatterPlot();
    }

    const circles = d3.select("#scatterPlot")
        .selectAll("circle.trackPoint");

    circles
        .attr("fill", "steelblue")
        .attr("r", 2.5)
        .attr("opacity", 0.5);

    circles.filter(d => d === selectedTrack)
        .attr("fill", "darkorange")
        .attr("r", 5)
        .attr("opacity", 1)
        .raise();

    d3.select("#trackSelect")
        .property("value", trackKey(track));

    drawLineChart(track);
}


// GRAPH 2: Track duration vs displacement

function drawScatterPlot() {
    d3.select("#scatterPlot").html("");

    const width = 560;
    const height = 260;

    d3.select("#viewSelect")
        .property("value", chartView);

    d3.select("#backToHeatmap")
        .property("hidden", selectedBin === null);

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

    // Filter by cell line and recording field

    const matches = d =>
        (selectedCellLine === null ||
            d.cell_line === selectedCellLine) &&
        (selectedField === "" ||
            fieldKey(d) === selectedField);

    const filteredData = cleanData.filter(matches);
    const matchingTracks = allTracks.filter(matches);

    const data = selectedBin ? selectedBin : filteredData;

    updateTrackOptions(selectedBin || matchingTracks);

    // Update findings based on the current selection

    showDensityFinding(data, selectedBin !== null);

    // Keep domains consistent when switching filters

    const xScale = (
        durationScale === "log"
            ? d3.scaleLog()
            : d3.scaleLinear()
    )
        .domain([
            1,
            Math.max(2, d3.max(cleanData, d => d.duration_frames) || 2)
        ])
        .range([60, 470]);

    const yScale = d3.scaleLinear()
        .domain([
            0,
            d3.max(cleanData, d => d.avg_displacement) || 1
        ])
        .range([210, 20])
        .nice();

    // Zoom into a selected heatmap bin

    if (selectedBin) {
        const xExtent = d3.extent(data, d => d.duration_frames);
        const yExtent = d3.extent(data, d => d.avg_displacement);

        const xPad = Math.max(
            1,
            (xExtent[1] - xExtent[0]) * 0.15
        );

        const yPad = Math.max(
            0.5,
            (yExtent[1] - yExtent[0]) * 0.15
        );

        xScale.domain([
            Math.max(1, xExtent[0] - xPad),
            xExtent[1] + xPad
        ]);

        yScale.domain([
            Math.max(0, yExtent[0] - yPad),
            yExtent[1] + yPad
        ]);
    }

    // Choose heatmap or scatterplot

    if (chartView === "heatmap") {
        drawHeatmap(svg, data, cleanData, xScale, yScale);
    } else {
        svg.selectAll("circle.trackPoint")
            .data(data)
            .enter()
            .append("circle")
            .attr("class", "trackPoint")
            .attr("cx", d => xScale(d.duration_frames))
            .attr("cy", d => yScale(d.avg_displacement))
            .attr("r", d => d === selectedTrack ? 5 : 2.5)
            .attr("fill", d =>
                d === selectedTrack ? "darkorange" : "steelblue"
            )
            .attr("opacity", d =>
                d === selectedTrack ? 1 : 0.5
            )
            .on("click", function(event, d) {
                selectTrack(d);
            })
            .append("title")
            .text(d =>
                `${d.cell_line} / ${d.field} / Track ${d.track_id}\n` +
                `Frames: ${d.duration_frames}\n` +
                `Mean displacement: ${d.avg_displacement.toFixed(2)} pixels/step\n` +
                `Division observations: ${d.divisions}`
            );

        svg.selectAll("circle.trackPoint")
            .filter(d => d === selectedTrack)
            .raise();
    }

    // Draw axes

    svg.append("g")
        .attr("transform", "translate(0, 210)")
        .call(d3.axisBottom(xScale).ticks(6, "~g"));

    svg.append("g")
        .attr("transform", "translate(60, 0)")
        .call(d3.axisLeft(yScale));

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

    // Calculate summary statistics for current filter

    const validTracks = matchingTracks.filter(d =>
        Number.isFinite(d.avg_displacement)
    );

    const steps = d3.sum(validTracks, d => d.valid_steps);

    const movement = steps > 0
        ? (
            d3.sum(
                validTracks,
                d => d.avg_displacement * d.valid_steps
            ) / steps
        ).toFixed(2)
        : "N/A";

    const divisions = d3.sum(matchingTracks, d => d.divisions);

    const observations = d3.sum(
        matchingTracks,
        d => d.observations
    );

    d3.select("#scatterPlot")
        .append("p")
        .text(
            `${selectedField || selectedCellLine || "All cell lines"} - ` +
            `${selectedBin ? data.length + " tracks in selected bin; " : ""}` +
            `${filteredData.length} plotted / ${matchingTracks.length} total tracks`
        );

    d3.select("#scatterPlot")
        .append("p")
        .text(
            `${observations.toLocaleString()} observations | ` +
            `Mean movement: ${movement} px/step | ` +
            `${divisions} division observations`
        );

    // Recording field statistics

    const field = allFields.find(d =>
        fieldKey(d) === selectedField
    );

    if (field) {
        const countText = field.frames
            ? `${field.frames} recorded frames | ` +
              `Cells in first / last recorded frame: ` +
              `${field.first_count} / ${field.last_count}`
            : "No recorded observations in this field.";

        d3.select("#scatterPlot")
            .append("p")
            .text(countText);

        if (Number.isFinite(field.peak_shift)) {
            d3.select("#scatterPlot")
                .append("p")
                .text(
                    `Peak shared movement: ${field.peak_shift.toFixed(2)} px ` +
                    `at frame ${field.peak_frame} (${field.peak_steps} steps). ` +
                    `Not proof of microscope movement.`
                );
        }
    }
}


// Draw heatmap using hexagonal bins

function drawHeatmap(svg, data, cleanData, xScale, yScale) {
    const hexbin = d3.hexbin()
        .x(d => xScale(d.duration_frames))
        .y(d => yScale(d.avg_displacement))
        .radius(8);

    const bins = hexbin(data);

    // Keep the color scale consistent across filters

    const maximum = d3.max(
        hexbin(cleanData),
        d => d.length
    ) || 1;

    const color = d3.scaleSequentialSqrt(d3.interpolateYlGnBu)
        .domain([0, maximum]);

    svg.append("defs")
        .append("clipPath")
        .attr("id", "heatmapClip")
        .append("rect")
        .attr("x", 60)
        .attr("y", 20)
        .attr("width", 410)
        .attr("height", 190);

    const plot = svg.append("g")
        .attr("clip-path", "url(#heatmapClip)");

    plot.selectAll("path.bin")
        .data(bins)
        .enter()
        .append("path")
        .attr("class", "bin")
        .attr("d", hexbin.hexagon())
        .attr("transform", d => `translate(${d.x}, ${d.y})`)
        .attr("fill", d => color(d.length))
        .attr("stroke", d =>
            d.includes(selectedTrack) ? "darkorange" : "#bbb"
        )
        .attr("stroke-width", d =>
            d.includes(selectedTrack) ? 2 : 0.25
        )
        .style("cursor", "pointer")
        .on("click", function(event, d) {
            selectedBin = Array.from(d);
            chartView = "scatter";

            if (!selectedBin.includes(selectedTrack)) {
                selectedTrack = null;

                d3.select("#lineChart")
                    .html("Select a track in this bin.");
            }

            drawScatterPlot();
        })
        .append("title")
        .text(d =>
            `${d.length} tracks in bin\n` +
            `Observed duration: ${d3.min(d, t => t.duration_frames)}–` +
            `${d3.max(d, t => t.duration_frames)} frames\n` +
            `Observed mean displacement: ` +
            `${d3.min(d, t => t.avg_displacement).toFixed(2)}–` +
            `${d3.max(d, t => t.avg_displacement).toFixed(2)} px/step\n` +
            `Click to explore individual tracks`
        );

    // Color legend shows the number of tracks in each bin

    const legend = d3.scaleSqrt()
        .domain([0, maximum])
        .range([210, 20]);

    for (let i = 0; i < 50; i++) {
        svg.append("rect")
            .attr("class", "legendSwatch")
            .attr("x", 488)
            .attr("y", 20 + i * 3.8)
            .attr("width", 12)
            .attr("height", 4)
            .attr("fill", color(legend.invert(20 + i * 190 / 49)))
            .style("cursor", "default");
    }

    svg.append("g")
        .attr("transform", "translate(500, 0)")
        .call(
            d3.axisRight(legend)
                .ticks(4)
                .tickFormat(d3.format("d"))
        );

    svg.append("text")
        .attr("x", 513)
        .attr("y", 235)
        .attr("text-anchor", "middle")
        .attr("font-size", 11)
        .text("Tracks/bin");
}


// Follow recorded parent and child links in branching tracks

function getTrackPaths(data) {
    const byId = new Map();
    const incoming = new Map();
    const parents = new Map();
    const hasChild = new Set();

    for (const row of data) {
        if (Number.isFinite(row.cell_id)) {
            byId.set(
                row.frame_t + "/" + row.cell_id,
                row
            );
        }
    }

    function addLink(parent, child) {
        if (
            !parent ||
            !child ||
            child.frame_t !== parent.frame_t + 1
        ) {
            return;
        }

        const parentKey = parent.frame_t + "/" + parent.cell_id;
        const childKey = child.frame_t + "/" + child.cell_id;

        if (!incoming.has(childKey)) {
            incoming.set(childKey, new Set());
        }

        incoming.get(childKey).add(parentKey);
    }

    for (const row of byId.values()) {
        const parent = byId.get(
            (row.frame_t - 1) + "/" + row.PARENT_ID
        );

        if (row.PARENT_ID !== -1) {
            addLink(parent, row);
        }

        for (const value of [
            row.target_spot_id,
            row.CHILD_IDS,
            row.DAUGHTER_IDS
        ]) {
            const ids = String(value ?? "").split(/[;,\s]+/);

            for (const id of ids) {
                if (
                    id !== "" &&
                    Number.isFinite(Number(id)) &&
                    Number(id) >= 0
                ) {
                    addLink(
                        row,
                        byId.get(
                            (row.frame_t + 1) + "/" + Number(id)
                        )
                    );
                }
            }
        }
    }

    // Avoid guessing when multiple parents are recorded

    for (const [child, candidates] of incoming) {
        if (candidates.size === 1) {
            const parent = [...candidates][0];

            parents.set(child, parent);
            hasChild.add(parent);
        }
    }

    const paths = [];

    for (const [key, row] of byId) {
        if (hasChild.has(key)) {
            continue;
        }

        const path = [row];
        let current = key;

        while (parents.has(current)) {
            current = parents.get(current);
            path.push(byId.get(current));
        }

        if (path.length > 1) {
            paths.push(path.reverse());
        }
    }

    return paths.sort((a, b) => b.length - a.length);
}


// GRAPH 3: Selected track position

function drawLineChart(track, branchIndex = 0) {
    d3.select("#lineChart").html("");

    // Find observations for the selected track

    let data = allPositions.filter(d =>
        d.cell_line === track.cell_line &&
        d.field === track.field &&
        d.track_id === track.track_id
    ).sort((a, b) => a.frame_t - b.frame_t);

    const fieldCount = allTracks.filter(d =>
        d.cell_line === track.cell_line &&
        d.field === track.field
    ).length;

    d3.select("#lineChart")
        .append("p")
        .text(
            `${track.cell_line} / ${track.field} / Track ${track.track_id} - ` +
            `${track.duration_frames} distinct frames - ` +
            `${fieldCount} track groups in field - ` +
            `${track.divisions} division observations` +
            `${Number.isFinite(track.avg_displacement)
                ? ""
                : " - no displacement value to plot"}`
        );

    // Compare selected track against its cell-line average

    const baseline = cellAverages.find(d =>
        d.cell_line === track.cell_line
    );

    const lineMean = baseline
        ? baseline.avg_displacement
        : undefined;

    const trackMean = track.avg_displacement;

    const stats = d3.select("#lineChart")
        .append("div")
        .attr("class", "trackStats");

    stats.append("span")
        .text("Track mean: ")
        .append("strong")
        .text(`${formatValue(trackMean)} px/step`);

    stats.append("span")
        .text(`${track.cell_line} mean: `)
        .append("strong")
        .text(`${formatValue(lineMean)} px/step`);

    // Calculate percentage difference in movement

    let comparison =
        "Movement comparison unavailable because a valid mean is missing.";

    if (
        Number.isFinite(trackMean) &&
        Number.isFinite(lineMean) &&
        lineMean > 0
    ) {
        const difference =
            100 * (trackMean - lineMean) / lineMean;

        if (Math.abs(difference) < 0.05) {
            comparison =
                "This track group has approximately the same " +
                "mean movement as its cell-line baseline.";
        } else {
            comparison =
                `This track group averages ` +
                `${Math.abs(difference).toFixed(1)}% ` +
                `${difference > 0 ? "more" : "less"} ` +
                `movement per recorded step than its cell-line baseline.`;
        }
    }

    d3.select("#lineChart")
        .append("p")
        .attr("class", "finding")
        .text(
            comparison +
            " This comparison helps identify tracks for closer inspection."
        );

    // Avoid connecting different cells in the same frame

    if (track.observations !== track.duration_frames) {
        const branches = getTrackPaths(data);

        if (branches.length === 0) {
            d3.select("#lineChart")
                .append("p")
                .text("No continuous recorded path is available for this track.");

            return;
        }

        const controls = d3.select("#lineChart")
            .append("div")
            .attr("class", "branchControls");

        controls.append("label")
            .attr("for", "branchSelect")
            .text("Linked path: ");

        const branchSelect = controls.append("select")
            .attr("id", "branchSelect");

        for (let i = 0; i < branches.length; i++) {
            const path = branches[i];

            branchSelect.append("option")
                .attr("value", i)
                .text(
                    `Path ${i + 1} - ${path.length} observations ` +
                    `(end ID ${path[path.length - 1].cell_id})`
                );
        }

        branchSelect.property("value", branchIndex)
            .on("change", function() {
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

    const xScale = d3.scaleLinear()
        .domain(d3.extent(data, d => d.frame_t))
        .range([70, 760]);

    const yScale = d3.scaleLinear()
        .domain(d3.extent(values))
        .range([250, 20])
        .nice();

    // Calculate average X and Y coordinates

    const meanX = d3.mean(
        data.filter(d => Number.isFinite(d.position_x_t)),
        d => d.position_x_t
    );

    const meanY = d3.mean(
        data.filter(d => Number.isFinite(d.position_y_t)),
        d => d.position_y_t
    );

    const means = [
        {
            value: meanX,
            color: "steelblue",
            name: "Mean X"
        },
        {
            value: meanY,
            color: "darkorange",
            name: "Mean Y"
        }
    ];

    // Draw dashed horizontal average lines

    svg.selectAll("line.positionMean")
        .data(means.filter(d => Number.isFinite(d.value)))
        .enter()
        .append("line")
        .attr("class", "positionMean")
        .attr("x1", 70)
        .attr("x2", 760)
        .attr("y1", d => yScale(d.value))
        .attr("y2", d => yScale(d.value))
        .attr("stroke", d => d.color)
        .attr("stroke-dasharray", "6,4")
        .attr("stroke-opacity", 0.75);

    // Create X position line

    const xLine = d3.line()
        .defined(d => Number.isFinite(d.position_x_t))
        .x(d => xScale(d.frame_t))
        .y(d => yScale(d.position_x_t));

    // Create Y position line

    const yLine = d3.line()
        .defined(d => Number.isFinite(d.position_y_t))
        .x(d => xScale(d.frame_t))
        .y(d => yScale(d.position_y_t));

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

    // Display averages and allow hovering over individual frames

    const readout = d3.select("#lineChart")
        .append("p")
        .text(
            `Dashed lines: path mean X ${formatValue(meanX)} px, ` +
            `Y ${formatValue(meanY)} px. Hover to inspect coordinates.`
        );

    const guide = svg.append("line")
        .attr("y1", 20)
        .attr("y2", 250)
        .attr("stroke", "#777")
        .attr("stroke-dasharray", "3,3")
        .attr("visibility", "hidden");

    const nearest = d3.bisector(d => d.frame_t).center;

    svg.append("rect")
        .attr("x", 70)
        .attr("y", 20)
        .attr("width", 690)
        .attr("height", 230)
        .attr("fill", "transparent")
        .style("cursor", "crosshair")
        .on("mousemove", function(event) {
            const frame = xScale.invert(
                d3.pointer(event, svg.node())[0]
            );

            const row = data[nearest(data, frame)];

            guide
                .attr("x1", xScale(row.frame_t))
                .attr("x2", xScale(row.frame_t))
                .attr("visibility", "visible");

            readout.text(
                `Frame ${row.frame_t} | ` +
                `X: ${formatValue(row.position_x_t)} px | ` +
                `Y: ${formatValue(row.position_y_t)} px`
            );
        })
        .on("mouseleave", function() {
            guide.attr("visibility", "hidden");

            readout.text(
                `Dashed lines: path mean X ${formatValue(meanX)} px, ` +
                `Y ${formatValue(meanY)} px. Hover to inspect coordinates.`
            );
        });

    // Legend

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


// Filter all graphs by clicking a cell-line bar

function filterCellLine(cellLine) {
    if (allTracks.length === 0) {
        return;
    }

    if (selectedCellLine === cellLine) {
        selectedCellLine = null;
    } else {
        selectedCellLine = cellLine;
    }

    d3.select("#barChart")
        .selectAll("rect")
        .attr("fill", d =>
            d.cell_line === selectedCellLine
                ? "darkorange"
                : "steelblue"
        );

    selectedTrack = null;
    selectedField = "";
    selectedBin = null;

    updateFieldOptions();
    drawScatterPlot();

    d3.select("#lineChart")
        .html("Click a heatmap bin, a scatterplot point, or choose a track.");
}
