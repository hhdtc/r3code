//! Refresh interval shared by background tasks.
use serde_json::Value;

pub struct ClientActivity;
impl ClientActivity {
    pub fn provider_refresh_interval(settings: &Value) -> u64 {
        let activity = &settings["backgroundActivity"];
        let profile = activity["profile"].as_str().unwrap_or("balanced");
        let base = if profile == "custom" {
            activity["baseProfile"].as_str().unwrap_or("balanced")
        } else {
            profile
        };
        let preset = match base {
            "performance" => 60_000,
            "battery-saver" => 900_000,
            _ => 300_000,
        };
        if profile == "custom" {
            activity["overrides"]["providerHealthRefreshInterval"]
                .as_u64()
                .unwrap_or(preset)
        } else if activity.is_null()
            || (profile == "balanced"
                && activity["baseProfile"].is_null()
                && activity["overrides"]
                    .as_object()
                    .is_none_or(|v| v.is_empty()))
        {
            settings["providerHealthRefreshInterval"]
                .as_u64()
                .unwrap_or(preset)
        } else {
            preset
        }
    }
}
