/** User-facing copy for vehicle create / catalog / routing / VRP. */

export type AppLang = "en" | "uk";

export const vehicleGarageCopy = {
  /** Create-vehicle dialog / button copy. */
  createVehicleTitle: {
    en: "Add vehicle",
    uk: "Додати транспортний засіб",
  },
  openCreateVehicle: {
    en: "Add vehicle",
    uk: "Додати ТЗ",
  },
  /** Saved-vehicles list (future entry point). */
  myVehiclesTitle: {
    en: "My vehicles",
    uk: "Мої транспортні засоби",
  },
  catalogTitle: {
    en: "Vehicle catalog",
    uk: "Каталог ТЗ",
  },
  catalogEmpty: {
    en: "No saved vehicles yet. Add one using Add vehicle.",
    uk: "Поки немає збережених ТЗ. Створіть через «Додати ТЗ».",
  },
  catalogEmptySearch: {
    en: "No vehicles match your search.",
    uk: "Немає збігів у каталозі.",
  },
  vehicleNamePlaceholder: {
    en: "Vehicle name…",
    uk: "Назва транспортного засобу…",
  },
  saveVehicle: {
    en: "Save",
    uk: "Зберегти",
  },
  saveVehicleDialogTitle: {
    en: "Save vehicle",
    uk: "Зберегти транспортний засіб",
  },
  saveVehicleDialogHint: {
    en: "Enter a name for this configuration. It will appear in your vehicle catalog.",
    uk: "Вкажіть назву конфігурації. Вона з’явиться в каталозі ТЗ.",
  },
  cancel: {
    en: "Cancel",
    uk: "Скасувати",
  },
  routeVehicleSectionLabel: {
    en: "Transport vehicle for route",
    uk: "Транспортний засіб для маршруту",
  },
  fleetSetupHint: {
    en: "Choose a vehicle from the list, then add it to a hub below (up to 5 vehicles per hub).",
    uk: "Оберіть ТЗ у списку, потім додайте на хаб нижче (до 5 ТЗ на один хаб).",
  },
  headerVehicleLabel: {
    en: "For routing",
    uk: "ТЗ для маршруту",
  },
  headerVehicleEmpty: {
    en: "Choose from catalog",
    uk: "Оберіть з каталогу",
  },
  headerVehicleListEmpty: {
    en: "No saved vehicles yet. Add one using Add vehicle.",
    uk: "Поки немає збережених ТЗ. Створіть через «Додати ТЗ».",
  },
  useForRouting: {
    en: "Use for route",
    uk: "Для маршруту",
  },
  sidebarPlanning: {
    en: "Planning",
    uk: "Планування",
  },
  draftVehicle: {
    en: "Current draft",
    uk: "Поточний черновик",
  },
  editInGarage: {
    en: "Edit",
    uk: "Редагувати",
  },
  applyDraftToFleet: {
    en: "Apply draft to this fleet slot",
    uk: "Застосувати черновик до цього ТЗ у флоті",
  },
  fleetVehicleAlreadyOnHub: {
    en: "This vehicle is already in the fleet — pick another from the list to add.",
    uk: "Це ТЗ уже у флоті — оберіть інше зі списку, щоб додати.",
  },
  fleetHubFree: {
    en: "Free hub",
    uk: "Вільний хаб",
  },
  fleetHubFull: {
    en: "Max. 5 vehicles",
    uk: "Макс. 5 ТЗ",
  },
  fleetPickHubOnMap: {
    en: "Pick on map",
    uk: "Обрати на карті",
  },
  fleetCatalogOptionInFleet: {
    en: "in fleet",
    uk: "у флоті",
  },
  fleetFinishHubPickFirst: {
    en: "Finish hub selection on the map or cancel it before adding another vehicle.",
    uk: "Завершіть вибір хаба на карті або скасуйте його, перш ніж додавати інше ТЗ.",
  },
} as const;

export function t(
  key: keyof typeof vehicleGarageCopy,
  language: AppLang,
): string {
  return vehicleGarageCopy[key][language];
}
