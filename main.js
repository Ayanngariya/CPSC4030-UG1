
// Store the processed data

let allTracks = [];
let allPositions = [];
let allFields = [];
let cellAverages = [];

let fieldCellCounts = new Map();


// Current dashboard selections

let selectedTrack = null;
let selectedCellLine = null;
let selectedField = "";

let durationScale = "log";
let chartView = "heatmap";
let selectedBin = null;


// Helper functions

function formatValue(value) {
    return Number.isFinite(value)
        ? value.toFixed(2)
        : "N/A";
}

function fieldKey(d) {
    return d.cell_line + "/" + d.field;
}

function trackKey(d) {
    return fieldKey(d) + "/" + d.track_id;
}

function matchesSelection(d) {
    return (
        (selectedCellLine === null ||
            d.cell_line === selectedCellLine) &&
        (selectedField === "" ||
            fieldKey(d) === selectedField)
    );
}

function createSVG(container, width, height) {
    return d3.select(container)
        .html("")
        .append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("width", width)
        .attr("height", height);
}


// Load all processed CSV files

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

    prepareCellCounts();

    drawBarChart();

    d3.selectAll(
        "#fieldSelect, #scaleSelect, #viewSelect, " +
        "#trackSelect, #reset, #example"
    ).property("disabled", false);

    resetDashboard(false);

}).catch(function(error) {

    console.error(error);

    d3.select("#scatterPlot")
        .text("Unable to load processed data.");

    d3.select("#barFinding")
        .text("Movement data unavailable.");

    d3.select("#densityFinding")
        .text("Track data unavailable.");

    d3.select("#countFinding")
        .text("Cell count data unavailable.");
});



// ==================================================
// GRAPH 1: AVERAGE DISPLACEMENT BY CELL LINE
// ==================================================

function drawBarChart() {

    const data = cellAverages.filter(d =>
        Number.isFinite(d.avg_displacement)
    );

    const width = 560;
    const height = 260;

    const svg = createSVG("#barChart", width, height);

    const xScale = d3.scaleLinear()
        .domain([
            0,
            d3.max(data, d => d.avg_displacement) || 1
        ])
        .range([115, 530])
        .nice();

    const yScale = d3.scaleBand()
        .domain(data.map(d => d.cell_line))
        .range([10, 215])
        .padding(0.2);

    // Draw the bars

    svg.selectAll("rect.bar")
        .data(data)
        .enter()
        .append("rect")
        .attr("class", "bar")
        .attr("x", xScale(0))
        .attr("y", d => yScale(d.cell_line))
        .attr("width", d =>
            xScale(d.avg_displacement) - xScale(0)
        )
        .attr("height", yScale.bandwidth())
        .attr("fill", d =>
            d.cell_line === selectedCellLine
                ? "darkorange"
                : "steelblue"
        )
        .on("click", function(event, d) {
            filterCellLine(d.cell_line);
        })
        .append("title")
        .text(d =>
            `${d.cell_line}: ` +
            `${formatValue(d.avg_displacement)} pixels/step`
        );

    // Draw axes

    svg.append("g")
        .attr("transform", "translate(0, 215)")
        .call(d3.axisBottom(xScale));

    svg.append("g")
        .attr("transform", "translate(115, 0)")
        .call(d3.axisLeft(yScale));

    svg.append("text")
        .attr("x", 320)
        .attr("y", 253)
        .attr("text-anchor", "middle")
        .text("Average displacement (pixels per step)");

    // Calculate the main finding

    const ranked = data.slice().sort((a, b) =>
        b.avg_displacement - a.avg_displacement
    );

    if (ranked.length === 0) {
        d3.select("#barFinding")
            .text("No valid displacement values.");

        return;
    }

    const high = ranked[0];
    const low = ranked[ranked.length - 1];

    const ratio = low.avg_displacement > 0
        ? (high.avg_displacement /
            low.avg_displacement).toFixed(2)
        : null;

    let finding =
        `${high.cell_line} has the highest mean displacement ` +
        `(${formatValue(high.avg_displacement)} px/step), while ` +
        `${low.cell_line} has the lowest ` +
        `(${formatValue(low.avg_displacement)} px/step).`;

    if (ratio !== null) {
        finding +=
            ` This is a ${ratio} times difference in observed mean movement.`;
    }

    finding +=
        " These averages provide a baseline for comparing cell movement.";

    d3.select("#barFinding").text(finding);
}



// ==================================================
// FILTERING AND DASHBOARD CONTROLS
// ==================================================

function updateBarColors() {

    d3.select("#barChart")
        .selectAll("rect.bar")
        .attr("fill", d =>
            d.cell_line === selectedCellLine
                ? "darkorange"
                : "steelblue"
        );
}


function updateFieldOptions() {

    const select = d3.select("#fieldSelect");

    select.html("");

    select.append("option")
        .attr("value", "")
        .text("All fields");

    const fields = [...new Set(
        allFields.filter(d =>
            selectedCellLine === null ||
            d.cell_line === selectedCellLine
        ).map(fieldKey)
    )].sort();

    fields.forEach(function(field) {

        select.append("option")
            .attr("value", field)
            .text(field);
    });

    select.property("value", selectedField);
}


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
        .text(d =>
            fieldKey(d) + " / ID " + d.track_id
        );

    select.property(
        "value",
        selectedTrack ? trackKey(selectedTrack) : ""
    );
}


function clearLineChart() {

    d3.select("#lineChart")
        .html("<p>Select a track to inspect its movement.</p>");

    d3.select("#branchControls").html("");

    d3.select("#trackStats").text("");

    d3.select("#positionStats").text("");

    d3.select("#trackFinding")
        .text("Select a track to compare its movement.");
}


function filterCellLine(cellLine) {

    selectedCellLine =
        selectedCellLine === cellLine
            ? null
            : cellLine;

    selectedTrack = null;
    selectedField = "";
    selectedBin = null;

    updateBarColors();
    updateFieldOptions();

    drawScatterPlot();
    drawCountChart();

    clearLineChart();
}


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

    d3.select("#viewSelect")
        .property("value", chartView);

    updateBarColors();
    updateFieldOptions();

    drawScatterPlot();
    drawCountChart();

    if (selectedTrack) {
        drawLineChart(selectedTrack);
    } else {
        clearLineChart();
    }
}


function selectTrack(track) {

    selectedTrack = track;

    drawScatterPlot();
    drawLineChart(track);

    d3.select("#trackSelect")
        .property("value", trackKey(track));
}


// Field dropdown

d3.select("#fieldSelect")
    .on("change", function() {

        selectedField = this.value;
        selectedBin = null;
        selectedTrack = null;

        drawScatterPlot();
        drawCountChart();

        clearLineChart();
    });


// Duration scale dropdown

d3.select("#scaleSelect")
    .on("change", function() {

        durationScale = this.value;
        selectedBin = null;

        drawScatterPlot();
    });


// Heatmap and scatterplot dropdown

d3.select("#viewSelect")
    .on("change", function() {

        chartView = this.value;
        selectedBin = null;

        drawScatterPlot();
    });


// Track dropdown

d3.select("#trackSelect")
    .on("change", function() {

        const track = allTracks.find(d =>
            trackKey(d) === this.value
        );

        if (track) {

            selectTrack(track);

        } else {

            selectedTrack = null;

            drawScatterPlot();
            clearLineChart();
        }
    });


// Reset buttons

d3.select("#reset")
    .on("click", function() {
        resetDashboard(false);
    });

d3.select("#example")
    .on("click", function() {
        resetDashboard(true);
    });

d3.select("#backToHeatmap")
    .on("click", function() {

        chartView = "heatmap";
        selectedBin = null;

        drawScatterPlot();
    });



// ==================================================
// GRAPH 2: TRACK DURATION VS DISPLACEMENT
// ==================================================

function drawScatterPlot() {

    const width = 560;
    const height = 260;

    const svg = createSVG(
        "#scatterPlot",
        width,
        height
    );

    d3.select("#viewSelect")
        .property("value", chartView);

    d3.select("#backToHeatmap")
        .property("hidden", selectedBin === null);

    // Keep tracks with valid plotting values

    const cleanData = allTracks.filter(d =>
        d.duration_frames > 0 &&
        Number.isFinite(d.avg_displacement)
    );

    const filteredData = cleanData.filter(
        matchesSelection
    );

    const matchingTracks = allTracks.filter(
        matchesSelection
    );

    const data = selectedBin
        ? selectedBin
        : filteredData;

    updateTrackOptions(
        selectedBin || matchingTracks
    );

    // Create scales

    const xScale = (
        durationScale === "log"
            ? d3.scaleLog()
            : d3.scaleLinear()
    )
        .domain([
            1,
            Math.max(
                2,
                d3.max(cleanData, d =>
                    d.duration_frames
                ) || 2
            )
        ])
        .range([60, 470]);

    const yScale = d3.scaleLinear()
        .domain([
            0,
            d3.max(cleanData, d =>
                d.avg_displacement
            ) || 1
        ])
        .range([215, 20])
        .nice();

    // Zoom into an individual heatmap bin

    if (selectedBin && data.length > 0) {

        const xExtent = d3.extent(
            data,
            d => d.duration_frames
        );

        const yExtent = d3.extent(
            data,
            d => d.avg_displacement
        );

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

    // Draw either heatmap or scatterplot

    if (chartView === "heatmap") {

        drawHeatmap(
            svg,
            data,
            cleanData,
            xScale,
            yScale
        );

    } else {

        svg.selectAll("circle.trackPoint")
            .data(data)
            .enter()
            .append("circle")
            .attr("class", "trackPoint")
            .attr("cx", d =>
                xScale(d.duration_frames)
            )
            .attr("cy", d =>
                yScale(d.avg_displacement)
            )
            .attr("r", d =>
                d === selectedTrack ? 5 : 2.5
            )
            .attr("fill", d =>
                d === selectedTrack
                    ? "darkorange"
                    : "steelblue"
            )
            .attr("opacity", d =>
                d === selectedTrack ? 1 : 0.5
            )
            .on("click", function(event, d) {

                selectTrack(d);
            })
            .append("title")
            .text(d =>
                `${fieldKey(d)} / Track ${d.track_id}\n` +
                `Duration: ${d.duration_frames} frames\n` +
                `Mean displacement: ` +
                `${formatValue(d.avg_displacement)} px/step\n` +
                `Division observations: ${d.divisions}`
            );

        svg.selectAll("circle.trackPoint")
            .filter(d => d === selectedTrack)
            .raise();
    }

    // Draw axes

    svg.append("g")
        .attr("transform", "translate(0, 215)")
        .call(
            d3.axisBottom(xScale)
                .ticks(6, "~g")
        );

    svg.append("g")
        .attr("transform", "translate(60, 0)")
        .call(d3.axisLeft(yScale));

    svg.append("text")
        .attr("x", 265)
        .attr("y", 253)
        .attr("text-anchor", "middle")
        .text(
            `Track duration (frames, ${durationScale} scale)`
        );

    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -115)
        .attr("y", 15)
        .attr("text-anchor", "middle")
        .text("Mean displacement (pixels/step)");

    // Display statistics and findings underneath

    showScatterStats(
        matchingTracks,
        filteredData,
        data
    );

    showDensityFinding(data);
}


// Draw the heatmap

function drawHeatmap(
    svg,
    data,
    cleanData,
    xScale,
    yScale
) {

    const hexbin = d3.hexbin()
        .x(d => xScale(d.duration_frames))
        .y(d => yScale(d.avg_displacement))
        .radius(8);

    const bins = hexbin(data);

    const maximum = d3.max(
        hexbin(cleanData),
        d => d.length
    ) || 1;

    const color = d3.scaleSequentialSqrt(
        d3.interpolateYlGnBu
    ).domain([0, maximum]);

    svg.append("defs")
        .append("clipPath")
        .attr("id", "heatmapClip")
        .append("rect")
        .attr("x", 60)
        .attr("y", 20)
        .attr("width", 410)
        .attr("height", 195);

    const plot = svg.append("g")
        .attr("clip-path", "url(#heatmapClip)");

    plot.selectAll("path.bin")
        .data(bins)
        .enter()
        .append("path")
        .attr("class", "bin")
        .attr("d", hexbin.hexagon())
        .attr("transform", d =>
            `translate(${d.x}, ${d.y})`
        )
        .attr("fill", d => color(d.length))
        .attr("stroke", d =>
            d.includes(selectedTrack)
                ? "darkorange"
                : "#bbb"
        )
        .attr("stroke-width", d =>
            d.includes(selectedTrack) ? 2 : 0.25
        )
        .on("click", function(event, d) {

            selectedBin = Array.from(d);
            chartView = "scatter";

            if (!selectedBin.includes(selectedTrack)) {

                selectedTrack = null;

                clearLineChart();
            }

            drawScatterPlot();
        })
        .append("title")
        .text(d =>
            `${d.length} tracks in bin\n` +
            `Duration: ` +
            `${d3.min(d, t => t.duration_frames)}–` +
            `${d3.max(d, t => t.duration_frames)} frames\n` +
            `Mean displacement: ` +
            `${formatValue(d3.min(d, t => t.avg_displacement))}–` +
            `${formatValue(d3.max(d, t => t.avg_displacement))} px/step\n` +
            `Click to inspect individual tracks`
        );

    // Heatmap color legend

    const legend = d3.scaleSqrt()
        .domain([0, maximum])
        .range([215, 20]);

    for (let i = 0; i < 50; i++) {

        const y = 20 + i * 195 / 49;

        svg.append("rect")
            .attr("x", 488)
            .attr("y", y)
            .attr("width", 12)
            .attr("height", 4)
            .attr("fill", color(legend.invert(y)));
    }

    svg.append("g")
        .attr("transform", "translate(500, 0)")
        .call(
            d3.axisRight(legend)
                .ticks(4)
                .tickFormat(d3.format("d"))
        );

    svg.append("text")
        .attr("x", 515)
        .attr("y", 235)
        .attr("text-anchor", "middle")
        .attr("font-size", 11)
        .text("Tracks/bin");
}


// Display Graph 2 statistics

function showScatterStats(
    matchingTracks,
    filteredData,
    data
) {

    const validTracks = matchingTracks.filter(d =>
        Number.isFinite(d.avg_displacement) &&
        d.valid_steps > 0
    );

    const steps = d3.sum(
        validTracks,
        d => d.valid_steps
    );

    const movement = steps > 0
        ? d3.sum(validTracks, d =>
            d.avg_displacement * d.valid_steps
        ) / steps
        : undefined;

    const observations = d3.sum(
        matchingTracks,
        d => d.observations
    );

    const divisions = d3.sum(
        matchingTracks,
        d => d.divisions
    );

    const scope =
        selectedField ||
        selectedCellLine ||
        "All cell lines";

    let summary =
        `${scope} | ` +
        `${filteredData.length} plotted / ` +
        `${matchingTracks.length} total tracks`;

    if (selectedBin) {
        summary += ` | ${data.length} tracks in selected bin`;
    }

    summary +=
        ` | ${observations.toLocaleString()} observations` +
        ` | Mean: ${formatValue(movement)} px/step` +
        ` | ${divisions} division observations`;

    d3.select("#scatterStats").text(summary);

    const field = allFields.find(d =>
        fieldKey(d) === selectedField
    );

    let fieldText = "";

    if (field) {

        if (field.frames > 0) {

            fieldText =
                `${field.frames} recorded frames | ` +
                `First/last cell count: ` +
                `${field.first_count} / ${field.last_count}`;

        } else {

            fieldText =
                "No recorded observations in this field.";
        }

        if (Number.isFinite(field.peak_shift)) {

            fieldText +=
                ` | Peak shared movement: ` +
                `${formatValue(field.peak_shift)} px ` +
                `at frame ${field.peak_frame} ` +
                `(${field.peak_steps} steps).`;
        }
    }

    d3.select("#fieldStats").text(fieldText);
}


// Calculate Graph 2 findings

function showDensityFinding(data) {

    if (data.length === 0) {

        d3.select("#densityFinding")
            .text("No valid tracks in this selection.");

        return;
    }

    const median = d3.median(
        data,
        d => d.avg_displacement
    );

    const inBand = data.filter(d =>
        d.avg_displacement >= 10 &&
        d.avg_displacement <= 20
    ).length;

    const percentage =
        (100 * inBand / data.length).toFixed(1);

    let finding =
        `${selectedBin ? "Selected bin" : "Current selection"}: ` +
        `${percentage}% of tracks (${inBand}/${data.length}) ` +
        `average 10–20 px/step. ` +
        `Median displacement: ${formatValue(median)} px/step.`;

    const durationMedian = d3.median(
        data,
        d => d.duration_frames
    );

    const shorter = data.filter(d =>
        d.duration_frames <= durationMedian
    );

    const longer = data.filter(d =>
        d.duration_frames > durationMedian
    );

    if (shorter.length && longer.length) {

        const shortMax = d3.max(
            shorter,
            d => d.avg_displacement
        );

        const longMax = d3.max(
            longer,
            d => d.avg_displacement
        );

        finding +=
            ` Maximum mean displacement: ` +
            `${formatValue(shortMax)} for tracks at or below ` +
            `${durationMedian} frames vs. ` +
            `${formatValue(longMax)} above it (px/step).`;
    }

    d3.select("#densityFinding").text(finding);
}



// ==================================================
// FOLLOW RECORDED CELL LINEAGE LINKS
// ==================================================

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

        const parentKey =
            parent.frame_t + "/" + parent.cell_id;

        const childKey =
            child.frame_t + "/" + child.cell_id;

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

            const ids = String(value ?? "")
                .split(/[;,\s]+/);

            for (const id of ids) {

                if (
                    id !== "" &&
                    Number.isFinite(Number(id)) &&
                    Number(id) >= 0
                ) {

                    addLink(
                        row,
                        byId.get(
                            (row.frame_t + 1) +
                            "/" + Number(id)
                        )
                    );
                }
            }
        }
    }

    // Avoid guessing when several parents are recorded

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

    return paths.sort((a, b) =>
        b.length - a.length
    );
}



// ==================================================
// GRAPH 3: SELECTED TRACK POSITION
// ==================================================

function drawLineChart(track, branchIndex = 0) {

    d3.select("#lineChart").html("");

    d3.select("#branchControls").html("");

    d3.select("#positionStats").text("");

    let data = allPositions.filter(d =>
        d.cell_line === track.cell_line &&
        d.field === track.field &&
        d.track_id === track.track_id
    ).sort((a, b) =>
        a.frame_t - b.frame_t
    );

    // Compare movement against the cell-line average

    const baseline = cellAverages.find(d =>
        d.cell_line === track.cell_line
    );

    const lineMean = baseline
        ? baseline.avg_displacement
        : undefined;

    const trackMean = track.avg_displacement;

    d3.select("#trackStats")
        .text(
            `${fieldKey(track)} / Track ${track.track_id}` +
            ` | ${track.duration_frames} distinct frames` +
            ` | ${track.divisions} division observations` +
            ` | Track mean: ${formatValue(trackMean)} px/step` +
            ` | Cell-line mean: ${formatValue(lineMean)} px/step`
        );

    let finding =
        "Movement comparison unavailable.";

    if (
        Number.isFinite(trackMean) &&
        Number.isFinite(lineMean) &&
        lineMean > 0
    ) {

        const difference =
            100 * (trackMean - lineMean) / lineMean;

        if (Math.abs(difference) < 0.05) {

            finding =
                "This track has approximately the same " +
                "mean movement as its cell-line average.";

        } else {

            finding =
                `This track group averages ` +
                `${Math.abs(difference).toFixed(1)}% ` +
                `${difference > 0 ? "more" : "less"} ` +
                `movement per recorded step than its cell-line average.`;
        }
    }

    finding +=
        " Population averages can hide individual differences.";

    // The finding is below the graph

    d3.select("#trackFinding").text(finding);

    // Handle tracks containing branches

    if (track.observations !== track.duration_frames) {

        const branches = getTrackPaths(data);

        if (branches.length === 0) {

            d3.select("#lineChart")
                .text("No continuous recorded path is available.");

            return;
        }

        const controls = d3.select("#branchControls");

        controls.append("label")
            .attr("for", "branchSelect")
            .text("Linked path: ");

        const select = controls.append("select")
            .attr("id", "branchSelect");

        branches.forEach(function(path, i) {

            select.append("option")
                .attr("value", i)
                .text(
                    `Path ${i + 1} - ` +
                    `${path.length} observations`
                );
        });

        branchIndex = Math.min(
            branchIndex,
            branches.length - 1
        );

        select.property("value", branchIndex)
            .on("change", function() {

                drawLineChart(
                    track,
                    Number(this.value)
                );
            });

        data = branches[branchIndex];
    }

    const values = data.flatMap(d =>
        [d.position_x_t, d.position_y_t]
    ).filter(Number.isFinite);

    if (data.length < 2 || values.length === 0) {

        d3.select("#lineChart")
            .text("Not enough position data to draw a line.");

        return;
    }

    const width = 560;
    const height = 260;

    const svg = createSVG(
        "#lineChart",
        width,
        height
    );

    const xScale = d3.scaleLinear()
        .domain(d3.extent(data, d => d.frame_t))
        .range([65, 530]);

    const yExtent = d3.extent(values);

    if (yExtent[0] === yExtent[1]) {

        yExtent[0] -= 1;
        yExtent[1] += 1;
    }

    const yScale = d3.scaleLinear()
        .domain(yExtent)
        .range([215, 25])
        .nice();

    // Calculate average X and Y positions

    const meanX = d3.mean(
        data.filter(d =>
            Number.isFinite(d.position_x_t)
        ),
        d => d.position_x_t
    );

    const meanY = d3.mean(
        data.filter(d =>
            Number.isFinite(d.position_y_t)
        ),
        d => d.position_y_t
    );

    const means = [
        {
            value: meanX,
            color: "steelblue"
        },
        {
            value: meanY,
            color: "darkorange"
        }
    ];

    // Draw dashed average lines

    svg.selectAll("line.mean")
        .data(
            means.filter(d =>
                Number.isFinite(d.value)
            )
        )
        .enter()
        .append("line")
        .attr("x1", 65)
        .attr("x2", 530)
        .attr("y1", d => yScale(d.value))
        .attr("y2", d => yScale(d.value))
        .attr("stroke", d => d.color)
        .attr("stroke-dasharray", "6,4")
        .attr("opacity", 0.7);

    // Draw X position

    const xLine = d3.line()
        .defined(d =>
            Number.isFinite(d.position_x_t)
        )
        .x(d => xScale(d.frame_t))
        .y(d => yScale(d.position_x_t));

    svg.append("path")
        .datum(data)
        .attr("d", xLine)
        .attr("fill", "none")
        .attr("stroke", "steelblue")
        .attr("stroke-width", 1.4);

    // Draw Y position

    const yLine = d3.line()
        .defined(d =>
            Number.isFinite(d.position_y_t)
        )
        .x(d => xScale(d.frame_t))
        .y(d => yScale(d.position_y_t));

    svg.append("path")
        .datum(data)
        .attr("d", yLine)
        .attr("fill", "none")
        .attr("stroke", "darkorange")
        .attr("stroke-width", 1.4);

    // Axes

    svg.append("g")
        .attr("transform", "translate(0, 215)")
        .call(
            d3.axisBottom(xScale)
                .ticks(10)
                .tickFormat(d3.format("d"))
        );

    svg.append("g")
        .attr("transform", "translate(65, 0)")
        .call(d3.axisLeft(yScale));

    svg.append("text")
        .attr("x", 295)
        .attr("y", 253)
        .attr("text-anchor", "middle")
        .text("Frame");

    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -120)
        .attr("y", 17)
        .attr("text-anchor", "middle")
        .text("Position (pixels)");

    // Legend

    svg.append("text")
        .attr("x", 390)
        .attr("y", 15)
        .attr("fill", "steelblue")
        .attr("font-size", 12)
        .text("X position");

    svg.append("text")
        .attr("x", 470)
        .attr("y", 15)
        .attr("fill", "darkorange")
        .attr("font-size", 12)
        .text("Y position");

    const averageText =
        `Dashed lines: mean X ${formatValue(meanX)} px, ` +
        `mean Y ${formatValue(meanY)} px. ` +
        `Hover to inspect coordinates.`;

    d3.select("#positionStats").text(averageText);

    // Hover interaction

    const guide = svg.append("line")
        .attr("y1", 25)
        .attr("y2", 215)
        .attr("stroke", "#777")
        .attr("stroke-dasharray", "3,3")
        .attr("visibility", "hidden");

    const nearest = d3.bisector(
        d => d.frame_t
    ).center;

    svg.append("rect")
        .attr("x", 65)
        .attr("y", 25)
        .attr("width", 465)
        .attr("height", 190)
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

            d3.select("#positionStats")
                .text(
                    `Frame ${row.frame_t} | ` +
                    `X: ${formatValue(row.position_x_t)} px | ` +
                    `Y: ${formatValue(row.position_y_t)} px`
                );
        })
        .on("mouseleave", function() {

            guide.attr("visibility", "hidden");

            d3.select("#positionStats")
                .text(averageText);
        });
}



// ==================================================
// GRAPH 4: CELL COUNT OVER TIME
// ==================================================

// Count distinct cells in each recorded frame.
// Do this once when the data loads.

function prepareCellCounts() {

    const grouped = new Map();

    for (const row of allPositions) {

        if (
            !Number.isFinite(row.frame_t) ||
            row.cell_id === null ||
            row.cell_id === undefined ||
            row.cell_id === ""
        ) {
            continue;
        }

        const key = fieldKey(row);

        if (!grouped.has(key)) {

            grouped.set(key, new Map());
        }

        const frames = grouped.get(key);

        if (!frames.has(row.frame_t)) {

            frames.set(row.frame_t, new Set());
        }

        // Sets prevent counting the same cell twice

        frames.get(row.frame_t)
            .add(row.cell_id);
    }

    fieldCellCounts = new Map();

    for (const [field, frames] of grouped) {

        const counts = [];

        for (const [frame, cells] of frames) {

            counts.push({
                frame: frame,
                count: cells.size
            });
        }

        counts.sort((a, b) =>
            a.frame - b.frame
        );

        fieldCellCounts.set(field, counts);
    }
}


// Combine counts for the current field selection

function getPopulationData() {

    const combined = new Map();

    for (const [field, counts] of fieldCellCounts) {

        const cellLine = field.split("/")[0];

        if (
            selectedCellLine !== null &&
            cellLine !== selectedCellLine
        ) {
            continue;
        }

        if (
            selectedField !== "" &&
            field !== selectedField
        ) {
            continue;
        }

        for (const row of counts) {

            if (!combined.has(row.frame)) {

                combined.set(row.frame, {
                    frame: row.frame,
                    count: 0,
                    fields: 0
                });
            }

            const current = combined.get(row.frame);

            current.count += row.count;
            current.fields += 1;
        }
    }

    return [...combined.values()]
        .sort((a, b) => a.frame - b.frame);
}


// Draw the cell population graph

function drawCountChart() {

    const data = getPopulationData();

    const scope =
        selectedField ||
        selectedCellLine ||
        "All cell lines";

    d3.select("#countScope")
        .text(
            selectedField
                ? scope + " — observed cell count"
                : scope + " — combined observed cell count"
        );

    if (data.length === 0) {

        d3.select("#countChart")
            .html("<p>No recorded cells in this selection.</p>");

        d3.select("#countStats").text("");

        d3.select("#countFinding")
            .text(
                "No cell observations are available. " +
                "Missing observations do not prove that a recording was empty."
            );

        return;
    }

    const width = 560;
    const height = 260;

    const svg = createSVG(
        "#countChart",
        width,
        height
    );

    // Scales

    const xExtent = d3.extent(
        data,
        d => d.frame
    );

    if (xExtent[0] === xExtent[1]) {

        xExtent[0] -= 1;
        xExtent[1] += 1;
    }

    const xScale = d3.scaleLinear()
        .domain(xExtent)
        .range([65, 530]);

    const yScale = d3.scaleLinear()
        .domain([
            0,
            d3.max(data, d => d.count) || 1
        ])
        .range([215, 20])
        .nice();

    // Light horizontal grid lines

    svg.append("g")
        .attr("transform", "translate(65, 0)")
        .call(
            d3.axisLeft(yScale)
                .ticks(5)
                .tickSize(-465)
                .tickFormat("")
        )
        .call(g => g.select(".domain").remove())
        .call(g => g.selectAll("line")
            .attr("stroke", "#e2e7ec")
        );

    // Preserve gaps in frames with no observations

    const byFrame = new Map(
        data.map(d => [d.frame, d])
    );

    const firstFrame = data[0].frame;

    const lastFrame =
        data[data.length - 1].frame;

    const plotData = d3.range(
        firstFrame,
        lastFrame + 1
    ).map(frame =>
        byFrame.get(frame) || {
            frame: frame,
            count: null
        }
    );

    // Draw cell population line

    const line = d3.line()
        .defined(d =>
            Number.isFinite(d.count)
        )
        .x(d => xScale(d.frame))
        .y(d => yScale(d.count));

    svg.append("path")
        .datum(plotData)
        .attr("d", line)
        .attr("fill", "none")
        .attr("stroke", "#258b75")
        .attr("stroke-width", 2);

    // Small points make isolated observations visible

    svg.selectAll("circle.countPoint")
        .data(data)
        .enter()
        .append("circle")
        .attr("cx", d => xScale(d.frame))
        .attr("cy", d => yScale(d.count))
        .attr("r", 1.2)
        .attr("fill", "#258b75");

    // Average population reference line

    const average = d3.mean(
        data,
        d => d.count
    );

    svg.append("line")
        .attr("x1", 65)
        .attr("x2", 530)
        .attr("y1", yScale(average))
        .attr("y2", yScale(average))
        .attr("stroke", "#777")
        .attr("stroke-dasharray", "5,4");

    // Draw axes

    svg.append("g")
        .attr("transform", "translate(0, 215)")
        .call(
            d3.axisBottom(xScale)
                .ticks(10)
                .tickFormat(d3.format("d"))
        );

    svg.append("g")
        .attr("transform", "translate(65, 0)")
        .call(d3.axisLeft(yScale));

    svg.append("text")
        .attr("x", 295)
        .attr("y", 253)
        .attr("text-anchor", "middle")
        .text("Frame");

    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -120)
        .attr("y", 17)
        .attr("text-anchor", "middle")
        .text("Observed number of cells");

    // Calculate population statistics

    const first = data[0];

    const last = data[data.length - 1];

    const peak = d3.greatest(
        data,
        d => d.count
    );

    const difference =
        last.count - first.count;

    const summary =
        `First: ${first.count.toLocaleString()} cells ` +
        `| Last: ${last.count.toLocaleString()} cells ` +
        `| Peak: ${peak.count.toLocaleString()} ` +
        `(frame ${peak.frame}) ` +
        `| Dashed line: mean ${average.toFixed(1)} cells`;

    d3.select("#countStats").text(summary);

    // Calculate findings underneath the graph

    let finding;

    if (difference > 0) {

        finding =
            `Observed cell count increased from ` +
            `${first.count.toLocaleString()} to ` +
            `${last.count.toLocaleString()} cells ` +
            `(+${difference.toLocaleString()}).`;

    } else if (difference < 0) {

        finding =
            `Observed cell count decreased from ` +
            `${first.count.toLocaleString()} to ` +
            `${last.count.toLocaleString()} cells ` +
            `(${difference.toLocaleString()}).`;

    } else {

        finding =
            `The first and last recorded frames both ` +
            `contain ${first.count.toLocaleString()} observed cells.`;
    }

    if (selectedField === "") {

        finding +=
            " Combined counts may change when recording fields " +
            "have different frame coverage. Select a field to inspect " +
            "its population pattern.";

    } else {

        finding +=
            " Changes in observed counts may reflect division, " +
            "cells entering or leaving the field, or annotation differences.";
    }

    d3.select("#countFinding").text(finding);

    // Hover over the graph to inspect individual frames

    const guide = svg.append("line")
        .attr("y1", 20)
        .attr("y2", 215)
        .attr("stroke", "#777")
        .attr("stroke-dasharray", "3,3")
        .attr("visibility", "hidden");

    const point = svg.append("circle")
        .attr("r", 4)
        .attr("fill", "#258b75")
        .attr("visibility", "hidden");

    const nearest = d3.bisector(
        d => d.frame
    ).center;

    svg.append("rect")
        .attr("x", 65)
        .attr("y", 20)
        .attr("width", 465)
        .attr("height", 195)
        .attr("fill", "transparent")
        .style("cursor", "crosshair")
        .on("mousemove", function(event) {

            const frame = xScale.invert(
                d3.pointer(event, svg.node())[0]
            );

            const row = data[nearest(data, frame)];

            guide
                .attr("x1", xScale(row.frame))
                .attr("x2", xScale(row.frame))
                .attr("visibility", "visible");

            point
                .attr("cx", xScale(row.frame))
                .attr("cy", yScale(row.count))
                .attr("visibility", "visible");

            d3.select("#countStats")
                .text(
                    `Frame ${row.frame} | ` +
                    `${row.count.toLocaleString()} observed cells | ` +
                    `${row.fields} recording field(s) with observations`
                );
        })
        .on("mouseleave", function() {

            guide.attr("visibility", "hidden");

            point.attr("visibility", "hidden");

            d3.select("#countStats")
                .text(summary);
        });
}
