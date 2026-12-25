import React from "react";
import { C } from "../../lib/theme";
import { STANDARDS_READ } from "../../lib/standards.ts";
import { fmtDate } from "../../lib/helpers";
import { Back, LINK, Title, card, small } from "./ui";

const SL = "https://strengthlevel.com/strength-standards/";
const SOURCES = [
  ["Lifts, pull-ups and dips", "Strength Level. Body-weight ratios, adjusted by the site's own by-age tables. Beginner beats 5% of its users, Novice 20%, Intermediate 50%, Advanced 80%, Elite 95%. Lifters enter their own numbers, so expect the bar to sit well above the general public.",
    [["Bench", SL + "bench-press/lb"], ["Squat", SL + "squat/lb"], ["Deadlift", SL + "deadlift/lb"], ["Overhead press", SL + "shoulder-press/lb"], ["Row", SL + "bent-over-row/lb"], ["Hip thrust", SL + "hip-thrust/lb"], ["Curl", SL + "barbell-curl/lb"], ["Romanian deadlift", SL + "romanian-deadlift/lb"], ["Pull-ups", SL + "pull-ups/lb"], ["Dips", SL + "dips/lb"]]],
  ["Push-ups", "Canadian Society for Exercise Physiology, 2019. Its five ratings are lined up with the app's five levels. Women doing full push-ups are compared with Strength Level instead.",
    [["CSEP table, reprinted by ACE", "https://contentcdn.eacefitness.com/assets/certification/ace-answers/forms/pt/36_Push-up_Assessment_Protocol.pdf"], ["Strength Level", SL + "push-ups/lb"]]],
  ["Grip", "Tomkinson and others, 2025: 2.4 million adults in 69 countries and regions.", [["Paper", "https://jyx.jyu.fi/bitstreams/b680ed2a-34a9-494e-acdb-760092f43fbc/download"]]],
  ["Plank", "Strand and others, 2014: college students, not adjusted for age. No Elite mark is published.", [["Paper", "https://pmc.ncbi.nlm.nih.gov/articles/PMC4096102"]]],
  ["Cardio", "The 1-mile walk formula of Kline, 1987, then the FRIEND treadmill registry, 2015. The walk is an estimate: a few points either way is noise.",
    [["Walk test", "https://pubmed.ncbi.nlm.nih.gov/3600239/"], ["FRIEND", "https://pmc.ncbi.nlm.nih.gov/articles/PMC4919021"]]],
  ["One-leg stand", "Springer and others, 2007: average best of three tries, by age group.", [["Paper", "https://geriatrictoolkit.missouri.edu/balance/Normative_Values_for_the_Unipedal_Stance_Test_Springer-JGPT.pdf"]]],
  ["Sit and rise", "The test is published; the on-target bands here are this app's own.", [["How it is scored", "https://topendsports.com/testing/tests/sitting-rising.htm"]]],
];

export default function Sources({ go }) {
  return (
    <div style={{ color: C.ink }}>
      <Back label="Coach" onClick={() => go(null)} />
      <Title>Where the levels come from</Title>
      <div style={card}>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.5 }}>
          <li>Each test compares you with a different crowd, so "Intermediate" on the bench and "Intermediate" in grip are not the same thing. That is why there is no single fitness score.</li>
          <li>Body-weight ratios favor lighter people, and published ones are rounded.</li>
          <li>Machines, cables and Smith machines never set a level. Their pulleys and lever arms differ, so they only show your own trend.</li>
          <li>One-rep maxes are estimated from sets of 1 to 10 reps.</li>
        </ul>
      </div>
      {SOURCES.map(([title, text, links]) => (
        <div key={title} style={card}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{title}</div>
          <div style={{ ...small, fontSize: 13.5, margin: "2px 0 4px" }}>{text}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0 16px" }}>
            {links.map(([name, url]) => <a key={url} href={url} target="_blank" rel="noreferrer" style={{ color: LINK, fontSize: 13.5, fontWeight: 650, padding: "9px 0" }}>{name}</a>)}
          </div>
        </div>
      ))}
      <div style={small}>Tables read {fmtDate(STANDARDS_READ + "T12:00:00")}.</div>
    </div>
  );
}
