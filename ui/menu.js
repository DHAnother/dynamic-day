"use strict";
// In-game window: the game's update-notice popup, with links that run /8 dn commands
const PAGE = 10;
const TIMES = ["morning", "day", "evening", "night"];
const link = (cmd, text, on) => `<a href="admincommand:/@dn ${cmd};"><font color="${on ? "#56ff56" : "#fff317"}">[${text}]</font></a> `;
const nice = a => (a.split(".").pop().replace(/_?(AERO|Aeroset|FINAL)/gi, "").replace(/_/g, " ").trim() || a).replace(/[<>&"]/g, "");
const choices = (s, key, list, scale = 1) => list.map(v => link(`menu set ${key} ${v * scale || v}`, v, s[key] === (v * scale || v))).join("");

module.exports = function startMenu(mod, state, actions) {
	function show(page, a, b, c) {
		// actions first, then draw the page the click came from
		if (page === "roll") { actions.roll(); page = ""; }
		if (page === "unpin") { actions.pin({ aero: "" }); page = ""; }
		if (page === "fx") { actions.effect({ value: a }); page = ""; }
		if (page === "set") { actions.set({ key: a, value: a === "useWeather" ? b === "on" : b }); page = "settings"; }
		if (page === "do") { // do <action> <part> <sky> <value>
			const [action, part, aero, value] = [a, b, c, arguments[4]];
			if (action === "show") (state().settings.pinnedAero ? actions.pin : actions.apply)({ aero });
			if (action === "pin") actions.pin({ aero: state().settings.pinnedAero === aero ? "" : aero });
			if (action === "toggle") actions.toggle({ part, aero, on: value === "on" });
			if (action === "tag") actions.tag({ aero, value });
			page = "sky"; a = part; b = aero;
		}

		const { settings: s, parts, current, part: now, blocked } = state();
		let body = (blocked || `Showing: ${current ? nice(current) : "nothing yet"}`) + (s.pinnedAero ? " (pinned)" : "") + "<br><br>";

		if (page === "list") { // list <part|fx> <page>
			const rows = a === "fx" ? Object.keys(s.tags).filter(x => s.tags[x] === s.effect) : parts[a] || [];
			const pages = Math.max(1, Math.ceil(rows.length / PAGE));
			const p = Math.min(pages, Math.max(1, Number(b) || 1));
			body += link("menu", "Back") + "<br><br>";
			for (const x of rows.slice((p - 1) * PAGE, p * PAGE))
				body += link(`menu sky ${a} ${x}`, nice(x), x === current) + (s.tags[x] || "") + ((s.disabled[a] || []).includes(x) ? " (off)" : "") + "<br>";
			if (!rows.length) body += "No skies here yet.<br>";
			body += `<br>Page ${p} of ${pages} `;
			if (p > 1) body += link(`menu list ${a} ${p - 1}`, "Previous");
			if (p < pages) body += link(`menu list ${a} ${p + 1}`, "Next");
		} else if (page === "sky") { // sky <part|fx> <sky>
			body += link(`menu list ${a} 1`, "Back") + `<br><br>${nice(b)}<br><br>`;
			body += link(`menu do show ${a} ${b}`, "Show") + link(`menu do pin ${a} ${b}`, s.pinnedAero === b ? "Pinned" : "Pin", s.pinnedAero === b) + "<br><br>";
			if (a !== "fx") {
				const off = (s.disabled[a] || []).includes(b);
				body += "In rotation: " + link(`menu do toggle ${a} ${b} ${off ? "on" : "off"}`, off ? "No" : "Yes", !off) + "<br><br>";
			}
			if (a !== "fx" && (state().settings.custom[a] || []).includes(b)) body += link(`remove ${a} ${b}`, "Remove custom sky") + "<br><br>";
			body += "Effect in this sky: " + ["clear", "rain", "snow", "none"].map(v => link(`menu do tag ${a} ${b} ${v}`, v, (s.tags[b] || "none") === v)).join("");
		} else if (page === "settings") {
			body += link("menu", "Back") + "<br><br>";
			body += "Time source: " + choices(s, "timeType", ["local", "server", "static"]) + "<br><br>";
			body += "Fixed time (static): " + choices(s, "staticTime", Object.keys(parts)) + "<br><br>";
			body += "Weather skies: " + link("menu set useWeather on", "On", s.useWeather) + link("menu set useWeather off", "Off", !s.useWeather) + "<br><br>";
			body += "Check interval (min): " + choices(s, "updateTryDelay", [5, 15, 30, 60], 60000) + "<br><br>";
			body += "Spawn delay (sec): " + choices(s, "delayAtSpawn", [1, 3, 5, 10], 1000) + "<br><br>";
			body += "Transition (1 fast, 10 slow): " + choices(s, "transitionTime", [1, 3, 5, 7, 10]);
		} else {
			body += link("menu roll", "Roll another sky") + (s.pinnedAero ? link("menu unpin", "Unpin") : "") + "<br><br>";
			body += "Rain/snow: " + ["any", "clear", "rain", "snow"].map(v => link(`menu fx ${v}`, v, s.effect === v)).join("") + "<br><br>";
			if (s.effect !== "any") body += link("menu list fx 1", `Skies marked ${s.effect}`) + "<br><br>";
			for (const suffix of ["", "-weather"])
				body += (suffix ? "Weather: " : "Clear: ") + TIMES.map(t => link(`menu list ${t + suffix} 1`, t, now === t + suffix)).join("") + "<br>";
			body += "<br>" + link("menu settings", "Settings");
		}
		mod.send("S_ANNOUNCE_UPDATE_NOTIFICATION", 1, { id: 0, title: "Dynamic Day", body });
	}

	mod.hook("C_ADMIN", 1, { order: -100 }, event => {
		if (!event.command.startsWith("dn ") || !event.command.includes(";")) return;
		event.command.split(";").filter(Boolean).forEach(x => mod.command.exec(x));
		return false;
	});
	mod.hook("C_CONFIRM_UPDATE_NOTIFICATION", 1, event => { if (event.id === 0) return false; });

	return show;
};
