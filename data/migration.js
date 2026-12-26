"use strict";

const DefaultSettings = {
	"timeType": "local",
	"staticTime": "night",
	"updateTryDelay": 1800000,
	"delayAtSpawn": 3000,
	"transitionTime": 5,
	"useWeather": true,
	"pinnedAero": "",
	"disabled": {},
	"custom": {},
	"effect": "any",
	"tags": { "EX01_ATW_Start_Aeroset.AERO.EX01_ATW_Start_01_Rain_A_AERO": "rain", "BF_snowBattle_aeroset.AERO.BF_snowBattle_renew_AERO": "snow" }
}

module.exports = function MigrateSettings(from_ver, to_ver, settings) {
	if (from_ver === undefined) {
		// Migrate legacy config file
		return { ...DefaultSettings, ...settings };
	} else if (from_ver === null) {
		// No config file exists, use default settings
		return JSON.parse(JSON.stringify(DefaultSettings));
	} else {
		// Migrate from older version (using the new system) to latest one
		if (from_ver + 1 < to_ver) {
			// Recursively upgrade in one-version steps
			settings = MigrateSettings(from_ver, from_ver + 1, settings);
			return MigrateSettings(from_ver + 1, to_ver, settings);
		}

		// If we reach this point it's guaranteed that from_ver === to_ver - 1, so we can implement
		// a switch for each version step that upgrades to the next version. This enables us to
		// upgrade from any version to the latest version without additional effort!
		switch (to_ver) {
			case 2:
				settings.staticTime = "night";
				break;
			case 3:
				settings.useWeather = true;
				break;
			case 4:
				Object.assign(settings, { pinnedAero: "", disabled: {}, custom: {} });
				break;
			case 5:
				Object.assign(settings, { effect: "any", tags: { "EX01_ATW_Start_Aeroset.AERO.EX01_ATW_Start_01_Rain_A_AERO": "rain", "BF_snowBattle_aeroset.AERO.BF_snowBattle_renew_AERO": "snow" } });
				break;
		}

		return settings;
	}
};