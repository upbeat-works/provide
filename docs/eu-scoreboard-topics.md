# Add and update EU scoreboard topics

A topic defines the maps, charts, scenarios and years readers can choose.
Each topic is one JSON file in
[`api/scoreboard/topics/`](../api/scoreboard/topics/).

The API reads these files on each request. Once a file reaches the running API,
reload the page to see it. No code imports, restart or web rebuild are needed.

For chart types, variable roles and grouping, use the
[chart reference](chart-config.md).

[Add a topic](#add-a-topic) · [Update a topic](#update-a-topic) ·
[Check and release](#check-and-release) · [Field reference](#field-reference) ·
[Troubleshooting](#troubleshooting)

## Add a topic

This example adds an **Air temperature** topic with a regional map and a chart
showing change over time. Start with that pair and check its values.

### 1. Copy a working example

| Example | Useful for |
| --- | --- |
| [`heat-stress.json`](../api/scoreboard/topics/heat-stress.json) | Regional maps and lines with a range. |
| [`socioeconomic.json`](../api/scoreboard/topics/socioeconomic.json) | Stacked bars, scatter plots, regional lines and country totals. |
| [`testing.json`](../api/scoreboard/topics/testing.json) | Lines, bubbles, box plots, fixed country lists and raster maps. |

Copy the closest example to `api/scoreboard/topics/air-temperature.json`.
The filename becomes the topic ID, selected with `?sector=air-temperature`.
The code calls topics *sectors*.

Use lowercase words or numbers separated by hyphens. Only `.json` files directly
in this directory are read; subdirectories are ignored.

### 2. Name the topic and choose its data

Set the required `label` to `Air temperature`. Optional `order` sets its menu
position: smaller numbers come first; files without an order come last. Ties
are sorted by filename. The first topic is the default. No `uid` field is needed.

Replace the copied map indicators, charts, scenarios and years with exact
source names. The source must provide these values for your chosen regions
and units. Charts and regional maps read `sparccle-internal` in ixmp4; raster
maps read `scse-spatial`. JSON settings do not create source data.

### 3. Define the map and chart

Here is the complete file. The map shows regional values for the selected year;
the chart shows country values over time.

```json
{
  "label": "Air temperature",
  "order": 40,
  "map": {
    "defaultIndicator": "Mean Air Temperature",
    "indicators": [
      {
        "name": "Mean Air Temperature",
        "variable": "Mean Air Temperature|Absolute Values (No Change)|Annual|Area|50th Percentile",
        "unit": "°C",
        "type": "choropleth",
        "europeLevel": "NUTS2",
        "level": "NUTS2"
      }
    ],
    "scenarios": [{ "id": "CurrentPolicies" }, { "id": "1.5C" }],
    "years": [2020, 2030, 2040, 2050, 2075, 2100]
  },
  "charts": [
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
  ]
}
```

Use double quotes, with no comments or trailing commas. Keep drafts outside the
running API's topics directory: one invalid file blocks topic loading. Then
[check and release](#check-and-release) the finished file.

## Update a topic

| Change | Edit |
| --- | --- |
| Topic name or menu position | `label` or `order`. |
| Map choices | `map.indicators`; also update `map.defaultIndicator` if you rename its indicator. |
| Scenario or year choices | `map.scenarios` or `map.years`. |
| Chart text, type or data | The matching entry in `charts`. |
| Chart order | The order of entries in `charts`. |

Changing the filename, an indicator's `name`, or a `chartId` affects saved
scoreboard links. Embedded charts keep their definition in the URL.
Removing a file removes its topic; keep at least one valid topic.
Follow the same checks below for additions and edits.

## Check and release

### 1. Preview the JSON

Open the scoreboard with `#preview` at the end of its URL:

```text
/impacts/eu-scoreboard/indicators#preview
```

A dialog opens with the current topic's JSON. Paste your file and click
**Preview**. Invalid JSON or config stays in the dialog with an error.
A valid draft changes the URL to `#preview=<compressed-base64url>` and loads
its maps and charts. **Edit JSON** opens the dialog again.

The link contains the draft, compressed with gzip. Copy the link to share it;
opening it loads the same config. Filters and comparisons use the draft too.
Empty charts show a message so missing data is visible. Preview hides image
export controls. To embed a draft chart, use its
[chart definition in the widget URL](chart-config.md#embed-a-chart).

Preview sends the JSON to the API in POST bodies. It does not write topic files
or change the published scoreboard. **Exit preview** returns to saved settings.
Preview links currently open **Explore indicators**; the overview ranking reads
the published topic file.

### 2. Check the displayed values

A valid file can still point to missing or conflicting source data. Check:

- The map and chart display values, with the expected titles and units.
- One map value and one chart value agree with the source.
- Country, scenario and year changes work for choices with known data.
- The all-countries view (`region=all`) gives the expected result, especially
  when using regional sums or a fixed list of regions.

Empty charts show a message in preview and are hidden on the published page.
Confirm that indicator maps and charts appear in **Explore indicators** during
preview, and check the overview ranking once the topic file is published.
See [Troubleshooting](#troubleshooting) for missing results.

### 3. Release the checked file

Deliver the checked JSON to production:

| Setup | Release step |
| --- | --- |
| Files included in the API Docker image | Build and deploy the API image with the changed files. It includes `api/scoreboard/topics/`. |
| Topics directory mounted into the API container | Replace the file in that mounted directory. The API reads it on the next request. |

A local file edit does not update production. After release, reload the page
and check the topic again. The web app needs no rebuild.

## Field reference

### Topic choices and defaults

Keep both `map` and `charts` in every file, even when one has no content.

| Field | Rule |
| --- | --- |
| `label` | Required topic name, shown in the Topic menu. |
| `order` | Optional number that sets menu order, smallest first. Topics without it come last. |
| `decimals` | Optional whole number from 0 to 6. Default decimal places for charts in the topic that omit `decimals`. |
| `map.indicators` | Map choices in menu order, with unique `name` values used in the URL. Use `[]` for charts only. |
| `map.defaultIndicator` | An exact indicator `name`; omit to use the first, or use `null` for no indicators. Unknown names are rejected. |
| `map.scenarios` | Nonempty list of objects with unique source `id` values. The first is the default. Labels come from Strapi when available; otherwise the ID is shown. |
| `map.years` | Nonempty list of four-digit numbers. Defaults to 2050 when listed, otherwise the first year. |
| `charts` | Chart definitions in page order. Use `[]` for a topic with only a map. |

Countries come from the shared [country list](../api/scoreboard/countries.ts).
The URL's `region` is a country name, such as `Austria`, or `all`; an invalid
country choice falls back to Europe (`all`). Europe is also the default when
no region is set. A topic with only charts still needs
scenarios and years. Changing the map indicator does not change the charts.

### Maps

A **regional map** uses `type: "choropleth"`, the full ixmp4 `variable` name, and
a required `europeLevel` and a `level` for the selected-country view. Source
region IDs must match `NUTS_ID` in the
[packaged boundaries](../api/scoreboard/data/README.md).

| Boundary setting | Allowed values | View it controls |
| --- | --- | --- |
| `europeLevel` | `"NUTS0"`, `"NUTS2"`, `"NUTS3"`. Required; no default. | Europe (`region=all`). NUTS0 draws countries; NUTS2 and NUTS3 draw regions across Europe. |
| `level` | `"NUTS1"`, `"NUTS2"`, `"NUTS3"`. Required. | Regions inside a selected country. |

The saved topics use `"europeLevel": "NUTS2"`. Setting it to `"NUTS3"`
changes the source query and boundaries for Europe without changing the
selected-country view. The source must contain data at the requested level;
the app does not split country or NUTS2 values into smaller regions.

With `"europeLevel": "NUTS0"`, the map reads country values, or builds country
totals when `aggregate` is `"sum"`. With NUTS2 or NUTS3, it reads regional values
directly and does not aggregate them. Country shapes can be clicked to select
a country in NUTS0 mode; use the Geography menu in regional modes. The ranking
map always shows countries.

`europeLevel` is not supported on raster indicators.

| Field on a regional-map indicator | Effect |
| --- | --- |
| `unit` | Selects one exact source unit, such as `"days/yr"`, when the variable has several. It does not convert values. |
| `aggregate: "sum"` | Builds country totals from `level` only when Europe uses `europeLevel: "NUTS0"`. |
| `colorRamp` | Sets map colours, for example `["#FEDB5C", "#E27B47"]`. Use at least two full six-digit hex colours. Invalid ramps use the default. Value limits stay unchanged. |

Set `unit` on each regional-map indicator that needs a source-unit filter.
For example, this selects heat-risk days when the source also has rows in `°C`:

```json
{
  "name": "High Heat Risk",
  "variable": "High Heat Risk|Absolute Values (No Change)|Annual|Area|50th Percentile",
  "unit": "days/yr",
  "type": "choropleth",
  "europeLevel": "NUTS2",
  "level": "NUTS2"
}
```

The unit must match the source exactly. It selects rows before map values or
country totals are built; it does not rename or convert them. Omitting it sends
no unit filter. A chart needs its own `data.unit`; the map setting does not apply
to charts. See [chart units](chart-config.md#select-source-units)
for charts that combine different measurements.

Map totals should add counts or losses, never means, rates or percentiles.
They include only regions with data: missing regions reduce a total, and a
country with no reported values stays absent.

Colour stops are spread across the map's buckets and shared with its legend.
Two stops form a simple ramp; three or more can show a change around a middle
colour, for example `["#2166AC", "#F7F7F7", "#B2182B"]`.

By default, indicator map colour bins are anchored across scenarios and years
to the `1.5C` (`2020`) minimum and `STS3` (`2100`) maximum configured in
[`api/scoreboard/bins.ts`](../api/scoreboard/bins.ts) (`DEFAULT_BIN_SCENARIOS`).
Topics that use a different scenario family or fixed limits (such as
`socioeconomic`) configure per-topic and per-indicator overrides under
`TOPIC_BIN_OVERRIDES` in that same file; any `null` limit falls back to the
displayed map's own min or max.

A **raster map** uses `type: "raster"` plus `name` and `indicator`, using an
`indicator` name that matches the `scoreboard` dataset in `scse-spatial` (for
example `"Annual Maximum Temperature"` — see the raster example in
[Scoreboard maps](eu-scoreboard-map-plan.md#regional-indicator-map)). Optional
`unit`, `reference`, `time` and `spatial` supply only display labels; they do not
select a layer or filter source values.

If `scse-spatial` uses a different scenario name, add `rasterName` to that scenario,
for example `{ "id": "1.5C", "rasterName": "1.5 °C" }`. Without it, `1.5C` is looked
up as `1-5c`, and the dataset uses `1-5-c`.
The API needs `SCSE_SPATIAL_URL`, `SCSE_SPATIAL_PLATFORM`, and `SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID`. Raster maps
require a selected country; they do not support the all-countries view. A layer
must be published for the exact country, scenario and year. Adding a choice to
JSON does not publish a raster layer.

`map.ranking` configures the overview country ranking and choropleth. Set
`variable` to the exact ixmp4 variable name, optional `unit` (and `model`) to
select rows when the source has multiple units, and `bins` to three strictly
increasing numeric upper limits (`≤b0`, `>b0–b1`, `>b1–b2`, `>b2`) that map
unrounded country values into the four risk bands (`Very Low`, `Low`, `Medium`,
`High`). Omit `map.ranking` when a topic has no overview ranking.

### Charts

Set `"hideInEuropeView": true` on a chart to show it only when a country is
selected. The Europe view skips the chart, its menu link and its data request.
This is set for **Population by age and sex** in the socioeconomic topic.

Set `"showOnlyInEuropeView": true` on a chart to show it only in the Europe
view (`region=all`). Country views skip the chart, its menu link and its data
request. Both flags default to omitted (`false`), keeping existing charts visible
in both views.

Setting both `"hideInEuropeView": true` and `"showOnlyInEuropeView": true` on
the same chart is rejected as a configuration error, because the two rules
contradict each other and would hide the chart in every view.

Set `"decimals"` (whole number from 0 to 6) at the topic root as a default or on
an individual chart to override it; omit both to keep automatic formatting.
Fallback order is `chart.decimals` → `topic.decimals` → automatic default.

The `charts` array controls chart order. The complete topic example above shows
where a chart belongs; the [chart reference](chart-config.md)
explains its fields and provides examples for each type.

| To configure… | Read… |
| --- | --- |
| Chart type, ID, title or linked case study | [Chart fields and types](chart-config.md#chart-fields). |
| Variables, role names, models or units | [Variables, models and units](chart-config.md#variables-models-and-units). |
| Regional or scenario comparisons | [Grouping](chart-config.md#grouping). |
| Country totals from regional data | [Country totals](chart-config.md#country-totals). |
| Ranges, bars, scatter, bubbles or box plots | [Examples](chart-config.md#examples). |
| Relative risk colours | [Risk colours](chart-config.md#risk-colours). |

## Troubleshooting

| What you see | What to check |
| --- | --- |
| Topic missing, or another topic selected | The filename sets the topic ID. Check the URL and confirm the `.json` file reached the running API's topics directory. |
| Topic settings fail to load | Check the API log for a filename and validation message. One invalid file, or an empty directory, blocks topic loading. |
| Empty map or missing chart | Check that the exact variables exist for the selected regions, scenario and year. |
| Conflicting units or duplicate heat-risk rows | Set `unit` on the regional-map indicator and `data.unit` on each chart. For heat-risk days, use `"days/yr"`. `unitFallback` cannot select rows. |
| Empty raster map | Check that `scse-spatial` has a layer for the selected country, scenario and year, including any `rasterName`. |
| Map or chart data error | Check API logs for source access failures, duplicate rows or conflicting units. Correct the source or query settings. |
| Country totals look too small | Sums include only regions with data. Check which regions reported values for that year. |

For a service maintainer, the definition request is
`/api/scoreboard/definition?sector=<topic-id>`. Browser data requests use
`/app/scoreboard/ranking`, `/app/scoreboard/map` and `/app/scoreboard/charts/<chartId>`. Inspect their result
bodies as well as HTTP status: a successful response can still contain a data
error or an empty result.
