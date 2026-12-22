# Chart reference

Use this reference to define a chart in an embed URL or a scoreboard topic.
For scoreboard files, map settings and release steps, see
[Add and update EU scoreboard topics](eu-scoreboard-topics.md).

[Chart fields](#chart-fields) · [Chart types](#choose-a-chart-type) ·
[Variables and units](#variables-models-and-units) · [Source units](#select-source-units) · [Grouping](#grouping) ·
[Country totals](#country-totals) · [Examples](#examples) · [Risk colours](#risk-colours) · [Embed a chart](#embed-a-chart)

## Chart fields

A chart definition can be passed directly to `/embed/chart`. For the scoreboard,
place it in the `charts` array of a file under
[`api/scoreboard/topics/`](../api/scoreboard/topics/).

| Field | Purpose |
| --- | --- |
| `chartId` | Chart name used in export filenames. Within a scoreboard topic, it must be unique and also identifies chart requests and page links. |
| `title` | Chart heading. |
| `description` | Text explaining what the reader sees. |
| `chartType` | One of the types below. |
| `hideInEuropeView` | Optional boolean. Set to `true` to hide the chart and its menu link when Geography is Europe (`region=all`). Its data is not requested in that view. Omitted or `false` keeps it visible. Cannot be `true` at the same time as `showOnlyInEuropeView`. Applies to saved topics and JSON previews. |
| `showOnlyInEuropeView` | Optional boolean. Set to `true` to show the chart and its menu link only when Geography is Europe (`region=all`). Its data is not requested when a country is selected. Omitted or `false` keeps it visible in country views. Cannot be `true` at the same time as `hideInEuropeView`. Applies to saved topics and JSON previews. |
| `decimals` | Optional whole number from 0 to 6. Fixes the decimal places of values on value-axis ticks and tooltips, such as `1` for 12.3 (year ticks stay four-digit integers; exact `0` renders as `0`; nonzero magnitudes `< 0.01` still use scientific notation (3 significant digits)). On `scatter`, `bubble` and `box_plot` charts, setting `decimals` replaces compact SI tick prefixes (`42k`, `1.23M`) with fixed-decimal ticks, and axis ticks are filtered to match the configured precision so coarse settings do not produce duplicate labels. Can also be set at the topic root as a default for charts that omit it (`chart.decimals` -> `topic.decimals` -> automatic default). Omit both to keep the existing automatic formatting. |
| `data` | Source variables and the settings that assign, group and display them. |
| `caseStudyId` | Optional Strapi case-study `documentId` string from the migrated CMS. Omit when there is no linked study. |

A complete chart definition:

```json
{
  "chartId": "mean-air-temperature",
  "title": "Mean air temperature",
  "description": "Annual mean air temperature for the selected country and scenario.",
  "chartType": "line",
  "data": {
    "unit": "°C",
    "variables": [
      "Mean Air Temperature|Absolute Values (No Change)|Annual|Area|50th Percentile"
    ]
  }
}
```

## Embed a chart

Use `/embed/chart` with a full chart definition in nested `chart[...]`
query parameters. It accepts the same fields as a topic's `charts` entry, so the
chart does not need to be saved in a topic. The scoreboard's graph export
links use this format too.

| Query param | Value |
| --- | --- |
| `chart[...]` | The full chart definition. Pass the object to `qs.stringify`. |
| `instance` | Required data source: `provide-internal` or `sparccle-internal`. |
| `scenario` | Exact source scenario ID, such as `CurrentPolicies`. |
| `region` | Region name in the chosen source, such as `Austria`, or `all` for Europe. |
| `year` | Four-digit year, such as `2050`. |
| `static` | Optional. Set to `true` to hide controls for image export. |

For example, set an iframe's `src` using the chart definition above:

```js
import { stringify } from 'qs';

const params = stringify({
  chart,
  instance: 'sparccle-internal',
  scenario: 'CurrentPolicies',
  region: 'Austria',
  year: '2050',
}, { arrayFormat: 'comma', commaRoundTrip: true, encodeValuesOnly: true });
const url = new URL('/embed/chart', 'https://your-provide-host.example');
url.search = params;
iframe.src = url.href;
```

Fields become parameters such as `chart[chartType]=line` and
`chart[data][variables]=Temperature%7CMean,Temperature%7CHigh`. Lists use commas;
a one-item list uses `[]` on its key so it stays a list. Commas inside names are
encoded as `%2C`. Keep the generated query intact when adding other parameters.
The widget reads it with `qs.parse` and `comma: true`, then restores the types of
`decimals`, `hideInEuropeView` and `showOnlyInEuropeView`. IDs and labels stay strings.

The widget reads the definition from the URL. `chartId` inside that definition
names the chart; it does not look up a saved chart. Topic edits do not change
an existing embed's definition. Source data is loaded when the widget opens.
The separate `instance` parameter selects the data source; it is not part of the
chart schema. Variables, models, scenarios and regions must exist in that source.
All chart types, roles, units and grouping settings below apply to embeds.

## Embed a map

Use `/embed/map` to show an EU Scoreboard map on its own, such as in a case
study's Live Chart block. Like a chart embed, it carries its definition in the
URL: `map[...]` holds one entry of a topic's `map.indicators`, so the map does
not need to be saved in a topic and topic edits do not change it.

| Query param | Value |
| --- | --- |
| `map[...]` | One map indicator, with the same fields as a topic's `map.indicators` entry. Pass the object to `qs.stringify`. |
| `scenario` | Exact source scenario ID, such as `CurrentPolicies`. |
| `region` | Country name, such as `Austria`, or `all` for Europe. |
| `year` | Four-digit year, such as `2050`. |
| `rasterScenario` | The selected scenario's `rasterName` in `scse-spatial`. Omit this if the layer uses the scenario ID. |
| `rasterAliases[...]` | Names of other scenarios used for the raster colour bounds. For example, a Current Policies map uses `rasterAliases[1.5C]=1.5 °C` for the 2020 minimum. |

The EU Scoreboard's map legend has a **Copy embed link** button that builds this
link for the map on screen. To build one yourself:

```js
import { stringify } from 'qs';

const params = stringify({
  map: { name: 'High Heat Risk', unit: 'days/yr', variable: 'High Heat Risk|Absolute Values (No Change)|Annual|Area|50th Percentile', type: 'choropleth', europeLevel: 'NUTS2', level: 'NUTS2' },
  scenario: 'CurrentPolicies',
  region: 'Austria',
  year: '2050',
}, { arrayFormat: 'comma', commaRoundTrip: true, encodeValuesOnly: true });
```

The map checks the definition against the topic schema and returns 400 for an
invalid definition. Regional maps use `sparccle-internal` and raster maps use
`scse-spatial` on `sparccle` (hierarchy 2). Neither needs an `instance` parameter. On a Europe map
drawn by country, clicking a country opens that country's regional map in the
same frame.

## Choose a chart type

| `chartType` | Use it to show | Fields that assign variables | Time shown |
| --- | --- | --- | --- |
| `line` | Change over time. | Each variable draws a line, in list order. | All available years. |
| `line_with_range` | A central line and two bounds. | `line`, `rangeLow`, `rangeHigh`. | All available years. |
| `stacked_bar` | Separate parts of a total. | Optional `stacks`; add `bars` for named bars. Without either, each variable is a segment. | Selected year. |
| `scatter` | Two values per place or scenario. | `x`, `y`. Points have equal size. | Selected year. |
| `bubble` | Two values, with a third shown by size. | `x`, `y`, `size`. | Selected year. |
| `box_plot` | One vertical bar and two whisker ends per category. | `bars`, `value`, `whiskerLow`, `whiskerHigh`. | Selected year. |

Charts read default runs from the selected `instance`; run versions are not set
in the schema. Scoreboard charts use `sparccle-internal`, and changing the map
indicator does not change them.

## Variables, models and units

Every `data.variables` entry is a full ixmp4 variable name, queried unchanged.
Role fields such as `x` or `rangeLow` match one whole part between `|` separators,
at any position. For example, `"line": "50th Percentile"` matches the final
part of `High Heat Risk|Absolute Values (No Change)|Annual|Area|50th Percentile`.

Each role must match exactly one variable per bar for named bars and box plots,
or one variable for the whole chart for other types, and every listed variable must be
used. Missing or unclear matches are errors. Role names also label axes and
stacks; plain lines and unnamed stacks derive labels from variable names.

| Field in `data` | Effect |
| --- | --- |
| `model` | Limits all chart variables to one exact ixmp4 model name. Without it, no model filter is sent; overlapping rows for a scenario and region can cause an error. |
| `unit` | Selects an exact source unit for all variables, such as `"days/yr"`, or a unit for each role, such as `{ "x": "°C", "y": "°C", "size": "days/yr" }`. It does not convert values. |
| `unitFallback` | Supplies a display unit only when the source has none. It does not convert or filter values. |

Models and units shown in the chart come from the returned data. A variable
with multiple source units is rejected unless `unit` selects one. A fallback
label cannot resolve that conflict. Use a role-to-unit object for charts that
combine measurements, such as temperature axes with heat-risk days as bubble
size. Omitted roles use the source unit without filtering. Stacked segments
must have matching units and represent separate parts of a total.

### Select source units

Set `data.unit` to a string when every variable uses the same unit:

```json
{
  "variables": [
    "High Heat Risk|Absolute Values (No Change)|Annual|Area|50th Percentile",
    "High Heat Risk|Absolute Values (No Change)|Annual|Area|5th Percentile",
    "High Heat Risk|Absolute Values (No Change)|Annual|Area|95th Percentile"
  ],
  "unit": "days/yr",
  "line": "50th Percentile",
  "rangeLow": "5th Percentile",
  "rangeHigh": "95th Percentile"
}
```

This is a `line_with_range` chart's `data` object. Each query selects rows whose
source unit is exactly `days/yr`. Rows in `°C` are excluded. A unit that has no
matching rows gives an empty result; there is no fallback to another unit.

When roles use different units, set `data.unit` to an object keyed by role.
The [bubble example](#bubble) uses `°C` for `x` and `y`, and `days/yr` for `size`.
These keys are chart roles, not variable names or axis labels:

| Chart type | Keys in a `unit` object |
| --- | --- |
| `line` | `line` (applies to every line). |
| `line_with_range` | `line`, `rangeLow`, `rangeHigh`. |
| `stacked_bar` | `segment` (applies to every segment). |
| `scatter` | `x`, `y`. |
| `bubble` | `x`, `y`, `size`. |
| `box_plot` | `value`, `whiskerLow`, `whiskerHigh`. |

Use matching units for a line and its bounds, or a box and its whiskers.
`unitFallback` only labels values when the source unit is missing; it cannot
resolve duplicate rows or convert values. Set map units separately on each
[regional-map indicator](eu-scoreboard-topics.md#maps).

## Grouping

Put grouping fields inside `data`. Use exact source region names or IDs.

| Settings | Result |
| --- | --- |
| `groupBy` omitted | Read the selected country's series. With `region=all`, box plots are hidden and other charts read a group per country. |
| `groupBy: "region"` and `regionLevel: "NUTS1"` or `"NUTS2"` | Read the selected country's NUTS regions. With `region=all`, read regions across countries. Box plots do not support grouping. |
| `groupBy: "region"` and `regions: [...]` | Read a fixed list, regardless of the selected country. This list takes precedence over `regionLevel`. |
| `groupBy: "scenario"` | Compare source scenarios at the selected country and year. Supported by stacked bars, scatter and bubbles. Named bars are excluded. |

Scenario grouping reads all matching source scenarios; the selected scenario
does not filter it. Lines and ranges can be grouped by region, but not by
scenario. Grouping by model or year is not supported.

For a country's NUTS regions, set `regionLevel` explicitly. Without a level or
fixed list, region grouping uses known geography links; it does not select that
country's NUTS regions.

## Country totals

Some values exist only for NUTS regions. To show country totals across Europe,
set `data.aggregate: "sum"` with `groupBy: "region"` and `regionLevel`. Omit a
fixed `regions` list. With `region=all`, the chart sums those regions into
countries; with one country selected, its regional values stay separate.

**Sum only values that can be added**, such as population counts or losses.
Never sum means, rates or percentiles. Box plots reject `aggregate` entirely.
The loader also rejects aggregation without `regionLevel`.

Totals include only regions with data for that year. Missing regions make a
total too small; a year with no reported values stays absent, not zero.
[Map totals](eu-scoreboard-topics.md#maps) use a separate setting on the map
indicator.

## Examples

The snippets below are **`data` objects**, to place inside a chart definition.
Set `chartType` as stated in each section. Short names such as `Temperature|Mean`
show the structure; replace them with exact names from your source.
The [topic guide](eu-scoreboard-topics.md#check-and-release) explains how to
check the resulting values in a running preview.

### Line with a range

Set `chartType: "line_with_range"`. Assign one variable to each role:

```json
{
  "variables": ["Temperature|Mean", "Temperature|Low", "Temperature|High"],
  "line": "Mean",
  "rangeLow": "Low",
  "rangeHigh": "High"
}
```

### Named bars and stacks

Set `chartType: "stacked_bar"`. This example draws two age-group bars, each
split into female and male population:

```json
{
  "variables": [
    "Population|Female|Age 0-14",
    "Population|Male|Age 0-14",
    "Population|Female|Age 15-24",
    "Population|Male|Age 15-24"
  ],
  "bars": ["Age 0-14", "Age 15-24"],
  "stacks": ["Female", "Male"]
}
```

Each variable must match one bar and one stack as whole `|`-separated parts.
Every bar/stack pair needs one variable. The arrays set bar and stack order,
independently of variable order. Named bars support no grouping or
`groupBy: "region"`.

Missing segments are omitted. Other segments keep their values, order and
colours. A bar with no segments keeps its label and empty space; a chart with
no values is hidden.

### Regional percentage bars

Set `chartType: "stacked_bar"`. This example draws one bar per NUTS2 region:

```json
{
  "variables": ["Population|Age 0-14", "Population|Age 65+"],
  "groupBy": "region",
  "regionLevel": "NUTS2",
  "stacks": ["Age 65+", "Age 0-14"],
  "stackMode": "percent"
}
```

`stacks` sets segment order. Each name must match one variable. With
`stackMode: "percent"`, available segments add up to 100% of their bar's
available total. Here that total covers only the two listed age groups, not
the whole population. Missing segments are omitted; zero totals stay blank.
Source units remain in the data details while the chart displays `%`.

### Scatter

Set `chartType: "scatter"`. This example compares two values for each NUTS2
region in the selected country:

```json
{
  "variables": [
    "Population|Age 25-44|Educational Attainment Low",
    "Population|Age 25-44|Educational Attainment High"
  ],
  "groupBy": "region",
  "regionLevel": "NUTS2",
  "x": "Educational Attainment Low",
  "y": "Educational Attainment High"
}
```

### Bubble

Set `chartType: "bubble"`. This fixed country list ignores the country filter;
the scenario and year still apply. The axes show temperature, and bubble size
shows heat-risk days:

```json
{
  "variables": [
    "Mean Air Temperature|Absolute Values (No Change)|Annual|Area|50th Percentile",
    "Maximum Air Temperature|Absolute Values (No Change)|Annual|Area|50th Percentile",
    "High Heat Risk|Absolute Values (No Change)|Annual|Area|50th Percentile"
  ],
  "unit": { "x": "°C", "y": "°C", "size": "days/yr" },
  "groupBy": "region",
  "regions": ["Austria", "Germany", "France"],
  "x": "Mean Air Temperature",
  "y": "Maximum Air Temperature",
  "size": "High Heat Risk",
  "riskFrom": "size"
}
```

`riskFrom` applies the [risk colours](#risk-colours) described below. Omit it to
use the normal series colour.

### Box plot

Set `chartType` to `"box_plot"`. List the categories in `bars` from left to right.
For each category, list three full variable names in `variables`. Each name
must contain one category and one of the three role names as whole parts
separated by `|`. The order of `variables` does not matter.

This example uses heatwave exposure from SPARCCLE for two birth cohorts.

```json
{
  "variables": [
    "Lifetime Exposure|Heatwave|Birth Cohort 1950|25th Percentile",
    "Lifetime Exposure|Heatwave|Birth Cohort 1950|50th Percentile",
    "Lifetime Exposure|Heatwave|Birth Cohort 1950|75th Percentile",
    "Lifetime Exposure|Heatwave|Birth Cohort 1955|25th Percentile",
    "Lifetime Exposure|Heatwave|Birth Cohort 1955|50th Percentile",
    "Lifetime Exposure|Heatwave|Birth Cohort 1955|75th Percentile"
  ],
  "bars": ["Birth Cohort 1950", "Birth Cohort 1955"],
  "value": "50th Percentile",
  "whiskerLow": "25th Percentile",
  "whiskerHigh": "75th Percentile"
}
```

The chart reads each bar height and both ends of its whisker directly from
the selected country's data for the chosen scenario and year. The birth years
come from the variable names. You can use other categories and measures in
the same way. Leave out `groupBy`, `regions`, `regionLevel` and `aggregate`.

## Risk colours

On scatter or bubble charts, `data.riskFrom` names the role used for colour.
Choose `"x"` or `"y"` for scatter; bubbles can also use `"size"`.

Bands use the values of the visible points, with the 25th and 75th percentiles
calculated by linear interpolation:

| Band | Values | Colour |
| --- | --- | --- |
| Low risk | Below the 25th percentile. | theme 200 (light). |
| Medium risk | From the 25th through the 75th percentile. | theme 500. |
| High risk | Above the 75th percentile. | theme 800 (dark). |

These are relative bands within the shown points, not fixed risk thresholds.
Changing filters can change the limits. Equal values share a band; a single
value or constant series falls in the medium band. Points without a value for
the named role keep their series colour.

## Missing data

Scatter points need both coordinates. Bubbles also need a positive size.
Box plots skip a category if any of its three values is missing. Risk bands use
only the remaining complete points.

On the published page, a chart with no visible values is hidden, including its
title and description. Preview keeps the title and shows a no-data message.
An error is shown as an error state. Use the
[topic guide's troubleshooting table](eu-scoreboard-topics.md#troubleshooting)
to trace missing data or a failed request.
