
const { DateTime } = require("luxon");

const startMenu = require("./ui/menu");
const aeroData = require("./data/aero.json");
const tz = require("./data/tz.json");

const allowedTimeType = ["local", "server", "static"];
const allowedDayPart = ["night", "night-weather", "morning", "morning-weather", "day", "day-weather", "evening", "evening-weather"];

class DynamicDayTime {
	constructor(mod) {
		mod.game.initialize("me");

		const serverTZ = tz[mod.publisher];

		let intervalRef = undefined;
		let lastAero = undefined;
		let lastDayPart = undefined;

		let activeAero;
		const sendAero = (aero, blendTime) => {
			// switch the previous sky off first so it can't stay on top of the new one
			if (activeAero && activeAero !== aero)
				mod.send("S_AERO", 1, { "enabled": false, "blendTime": blendTime, "aeroSet": activeAero });
			activeAero = aero;
			mod.send("S_AERO", 1, {
				"enabled": true,
				"blendTime": blendTime,
				"aeroSet": aero
			});
		};

		const resetAero = () => {
			mod.send("S_SPAWN_NPC", mod.majorPatchVersion >= 101 ? 12 : 11, {
				gameId: 696969696969,
				templateId: 8005000, 
				huntingZoneId: 1023,
				spawnScript: 105,
				visible: true
			})
			mod.send("S_DESPAWN_NPC", 3, {
				gameId: 696969696969,
				type: 1
			})
		}

		const applyAero = (aero, blendTime) => {
			if(!mod.game.isIngame || mod.game.me.inDungeon) return;
			resetAero();
			sendAero(aero, blendTime);
		};

		const getCurrentDayState = () => {
			let hours = 0;
			switch(mod.settings.timeType) {
				case("local"): hours = DateTime.local().hour; break;
				case("server"): hours = serverTZ ? DateTime.utc().setZone(serverTZ).hour : DateTime.local().hour; break;
				case("static"): return mod.settings.staticTime;
				default : hours = DateTime.local().hour; break;
			}
			if ((hours >= 23) || (hours <= 4)) return mod.settings.useWeather ? "night-weather" : "night";
			else if (hours >= 5 && hours <= 10) return mod.settings.useWeather ? "morning-weather" :"morning";
			else if (hours >= 11 && hours <= 16) return mod.settings.useWeather ? "day-weather" : "day";
			else if (hours >= 17 && hours < 23) return mod.settings.useWeather ? "evening-weather" : "evening";
		}

		// all skies listed for a day part, including ones added in the panel
		const listFor = part => [...aeroData.enumAero[part], ...(mod.settings.custom[part] || [])];

		const show = (aero, blendTime = mod.settings.transitionTime) => {
			lastAero = aero;
			applyAero(aero, blendTime);
		};

		const generateAero = (force = false) => {
			const part = getCurrentDayState();
			if (mod.settings.pinnedAero) {
				if (force || lastAero !== mod.settings.pinnedAero) show(mod.settings.pinnedAero);
				return;
			}
			if (!force && part === lastDayPart) return;
			lastDayPart = part;

			const off = mod.settings.disabled[part] || [];
			let pool = listFor(part).filter(x => !off.includes(x));
			if (!pool.length) pool = listFor(part);

			const effect = mod.settings.effect;
			if (effect !== "any") {
				const has = x => mod.settings.tags[x] === effect;
				// prefer this time of day, otherwise any sky marked with the effect
				const match = pool.filter(has);
				const anywhere = Object.keys(mod.settings.tags).filter(has);
				if (match.length) pool = match;
				else if (anywhere.length) pool = anywhere;
			}
			const others = pool.filter(x => x !== lastAero);
			if (others.length) pool = others;
			show(pool[Math.floor(Math.random() * pool.length)]);
		};

		const restartTimer = () => {
			mod.clearInterval(intervalRef);
			intervalRef = mod.setInterval(generateAero, mod.settings.updateTryDelay);
		};

		const int = (v, min, max) => Math.min(max, Math.max(min, Math.round(Number(v)) || min));

		const state = () => ({
			settings: mod.settings,
			parts: Object.fromEntries(allowedDayPart.map(p => [p, listFor(p)])),
			builtin: aeroData.enumAero,
			current: lastAero || "",
			part: getCurrentDayState(),
			blocked: !mod.game.isIngame ? "Not in game yet" : mod.game.me.inDungeon ? "In a dungeon, sky changes are off" : ""
		});

		const actions = {
			apply: ({ aero }) => show(String(aero)),
			pin: ({ aero }) => {
				mod.settings.pinnedAero = String(aero || "");
				generateAero(true);
			},
			roll: () => generateAero(true),
			tag: ({ aero, value }) => {
				if (["clear", "rain", "snow"].includes(value)) mod.settings.tags[String(aero)] = value;
				else delete mod.settings.tags[String(aero)];
			},
			effect: ({ value }) => {
				if (!["any", "clear", "rain", "snow"].includes(value)) return;
				mod.settings.effect = value;
				mod.settings.pinnedAero = "";
				generateAero(true);
			},
			toggle: ({ part, aero, on }) => {
				if (!allowedDayPart.includes(part)) return;
				const off = (mod.settings.disabled[part] || []).filter(x => x !== aero);
				if (!on) off.push(aero);
				mod.settings.disabled[part] = off;
			},
			add: ({ part, aero }) => {
				aero = String(aero || "").trim();
				if (!allowedDayPart.includes(part) || !/^[\w.]+$/.test(aero) || listFor(part).includes(aero)) return;
				mod.settings.custom[part] = [...(mod.settings.custom[part] || []), aero];
			},
			remove: ({ part, aero }) => {
				if (!allowedDayPart.includes(part)) return;
				mod.settings.custom[part] = (mod.settings.custom[part] || []).filter(x => x !== aero);
			},
			set: ({ key, value }) => {
				const s = mod.settings;
				if (key === "timeType" && allowedTimeType.includes(value)) s.timeType = value;
				else if (key === "staticTime" && allowedDayPart.includes(value)) s.staticTime = value;
				else if (key === "useWeather") s.useWeather = !!value;
				else if (key === "transitionTime") s.transitionTime = int(value, 1, 10);
				else if (key === "delayAtSpawn") s.delayAtSpawn = int(value, 0, 60000);
				else if (key === "updateTryDelay") {
					s.updateTryDelay = int(value, 60000, 86400000);
					restartTimer();
				}
				else return;
				if (["timeType", "staticTime", "useWeather"].includes(key)) generateAero(true);
			}
		};

		// write settings to disk right after every change, not only when Toolbox closes cleanly
		for (const [name, action] of Object.entries(actions)) {
			actions[name] = args => {
				action(args || {});
				if (typeof mod.saveSettings === "function") mod.saveSettings();
			};
		}
		const menu = startMenu(mod, state, actions);
		
		mod.hook("S_LOGIN", "event", () => { 
			restartTimer();
		});

		mod.hook("S_RETURN_TO_LOBBY", "event", () => {
			mod.clearInterval(intervalRef);
		});
		
		mod.hook("S_SPAWN_ME", "event", () => {
			mod.setTimeout(()=> {
				if(lastAero === undefined)
					generateAero();
				else
					applyAero(lastAero, 1);
			}, mod.settings.delayAtSpawn);
		});

		
		mod.command.add("dn", {
			"ui": () => menu(),
			"menu": (...args) => menu(...args),
			"add": (part, aero) => { actions.add({ part, aero }); menu("list", part); },
			"remove": (part, aero) => { actions.remove({ part, aero }); menu("list", part); },
			"type": (type) => { 
				if (!allowedTimeType.includes(type)) {
					mod.command.message("Invalid time type parameter!");
					return;
				}
				mod.settings.timeType = type;
				mod.command.message(`Time type changed to "${mod.settings.timeType}"`)
			},
			"day": (daypart) => {
				if(mod.settings.timeType !== "static") {
					mod.command.message("You can't manually change current status - time type is not static");
					return;
				}

				if(!allowedDayPart.includes(daypart)) {
					mod.command.message("Invalid day type parameter!");
					return;
				}
				
				mod.settings.staticTime = daypart;
				generateAero(true);
			},
			"weather": () => {
				mod.settings.useWeather = !mod.settings.useWeather;
				mod.command.message(`Apply weather: ${mod.settings.useWeather}`);
			},
			"roll": () => {
				mod.command.message("Applying different aero based on day time");
				generateAero(true);
			}
		})
	}
}

module.exports = DynamicDayTime;