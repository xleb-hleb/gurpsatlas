import obsidian from "stylelint-config-obsidianmd"

// Apply the Obsidian review rules to the plugin, targeting the scanner's Electron 31 baseline.
const feature = "plugin/no-unsupported-browser-features"
export default {
  plugins: obsidian.plugins,
  rules: {
    ...obsidian.rules,
    [feature]: [true, { ...obsidian.rules[feature][1], browsers: ["electron >= 31"] }]
  }
}
