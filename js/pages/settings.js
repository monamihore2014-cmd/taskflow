import { initializePage } from "../ui/app.js";
import { WeatherService } from "../services/weather-service.js";
import { createSettingsController } from "../ui/settings-controller.js";
import { bindSettingsForm } from "../ui/settings-form.js";
import { bindCategorySettings } from "../ui/category-settings.js";
import { bindDataManagement } from "../ui/data-management.js";

const { state, feedback } = initializePage("settings");
const controller = createSettingsController({ state, weatherService: new WeatherService() });
bindSettingsForm({ state, controller, feedback });
bindCategorySettings({ state, feedback });
bindDataManagement({ state, feedback });
