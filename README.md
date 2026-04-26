# Wumpus World — Knowledge-Based Agent
### AI 2002 – Artificial Intelligence | Assignment 6 | Spring 2026

## Live Demo
🔗 [https://wumpus-agent-eight.vercel.app](https://wumpus-agent-eight.vercel.app)

## Overview
A web-based Knowledge-Based Agent that navigates a Wumpus World grid using Propositional Logic and Resolution Refutation to deduce safe cells before moving.

## Features
- Dynamic grid sizing (3×3 up to 7×7)
- Random placement of Pits and Wumpus each game
- Breeze and Stench percept generation
- Propositional Logic Knowledge Base (KB)
- CNF-based Resolution Refutation inference engine
- Real-time metrics dashboard (Inference Steps, Cells Visited)
- Color-coded grid visualization

## How It Works
1. Agent starts at [0,0] and senses percepts
2. Percepts are added to the KB as CNF clauses
3. Resolution Refutation proves which cells are safe
4. Agent moves only to KB-proven safe cells
5. Process repeats until Gold is found or no safe moves remain

## Tech Stack
- HTML5, CSS3, JavaScript (Vanilla)
- Deployed on Vercel

## How To Run Locally
1. Clone the repository
2. Open `index.html` with Live Server in VSCode
3. Click New Game and use Step Agent or Auto Run

## Project Structure
- index.html — UI structure
- style.css — Styling and theme
- app.js — KB, Resolution logic, Agent

## Author
Aitzaz Ali — National University of Computer and Emerging Sciences