import { defineConfig, globalIgnores } from "eslint/config"
import obsidianmd from "eslint-plugin-obsidianmd"

export default defineConfig([
  globalIgnores(["main.js", "tests/**", "data.json"]),
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: ["eslint.config.mjs", "stylelint.config.mjs"] } }
    }
  }
])
