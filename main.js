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
        .attr("fill", "steelblue");

    // Actual drawing of the axis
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