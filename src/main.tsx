import { createRoot } from "react-dom/client"
import { App } from "./App"
import "./styles.css"
import "./desktop.css"
import "./workspace.css"
const root = document.getElementById("root")
if (root) createRoot(root).render(<App />)
