// Home Assistant entitás-azonosítók – egyetlen helyen. Függőségmentes modul (a room-panel csomag is ezt importálja):
// ide nem kerülhet import.
export const E = Object.freeze({
  // Fűtés: központi állapot, éjszakai határ, hibák, érzékelők
  hvacCentral: "sensor.hvac_central",
  heatingNightLimit: "sensor.heating_night_limit",
  heatingFault: "binary_sensor.unit_5",
  heatingBoilerProbeValid: "binary_sensor.heating_boiler_probe_valid",
  heatingWoodBurnout: "binary_sensor.heating_wood_burnout",
  heatingMixedActive: "binary_sensor.heating_mixed_active",
  heatingWoodRaise: "input_number.heating_wood_raise", // a fa-üzem célemelése (°C), custom_templates/futes.jinja fa_emeles
  mixedStoveTemp: "sensor.mixed_stove_temp",
  gasBoiler: "switch.gas_boiler",
  diningRadiatorHeating: "binary_sensor.etkezo_radiator_on",
  outdoorTemp: "sensor.outdoor_temp",
  yardTemp: "sensor.yard_temp",

  // Klíma és hűtés/fűtés igény
  houseMode: "input_select.house_mode",
  acUpstairs: "climate.ac_upstairs",
  acGround: "climate.ac_ground",
  acGree: "climate.ac_gree",
  heatDemandUpstairs: "binary_sensor.ac_heat_emelet_demand",
  heatDemandGround: "binary_sensor.ac_heat_foldszint_demand",
  heatDemandGree: "binary_sensor.ac_heat_unit_4_demand",
  coolDemandUpstairs: "binary_sensor.ac_cool_emelet_demand",
  coolDemandGround: "binary_sensor.ac_cool_foldszint_demand",
  coolDemandGree: "binary_sensor.ac_cool_unit_4_demand",

  // Szobatermosztátok
  thermostatStudy: "climate.thermostat_study",
  thermostatChild: "climate.thermostat_child",
  thermostatHall: "climate.thermostat_hall",
  thermostatLiving: "climate.thermostat_living",
  thermostatGuest1: "climate.thermostat_guest1",
  thermostatGuest2: "climate.thermostat_guest2",

  // Időjárás és nap
  sun: "sun.sun",
  sunElevation: "sensor.sun_solar_elevation",

  // Nyitásérzékelők
  contactStudy: "binary_sensor.study_contact",
  contactBalcony: "binary_sensor.balcony_contact",
  contactChildLeft: "binary_sensor.child_left_contact",
  contactChildRight: "binary_sensor.child_right_contact",
  contactHall: "binary_sensor.hall_contact",
  contactGuest1: "binary_sensor.guest1_contact",
  contactGuest2: "binary_sensor.guest2_contact",

  // Kamerák és személyérzékelés
  cameraFront: "camera.camera_front",
  cameraBack: "camera.camera_back",
  cameraDoorbell: "camera.camera_doorbell",
  personFrontYard: "binary_sensor.person_front_yard",
  personBackGarden: "binary_sensor.person_back_garden",
  personAtGate: "binary_sensor.person_at_gate",

  // Kapu és kaputelefon
  gateState: "input_select.gate_state",
  gateOpenScript: "script.gate_open_script",
  gatePosition: "sensor.gate_position",
  gatePositionCamera: "sensor.gate_position_camera",

  // Tévék
  tvLiving: "media_player.tv_living",
  tvHall: "media_player.tv_hall",
  tvLivingOn: "binary_sensor.tv_living_on",
  tvHallOn: "binary_sensor.tv_hall_on",
  tvLivingApp: "sensor.tv_living_app",

  // Porszívó
  vacuum: "vacuum.vacuum",
  vacuumBattery: "sensor.unit_12_battery_level",
  vacuumFilterLife: "sensor.vacuum_filter_life",
  vacuumCleanArea: "sensor.vacuum_clean_area",
  vacuumCleanTime: "sensor.vacuum_clean_time",
  vacuumRoomScript: "script.vacuum_room_script",

  // Egyéb
  printer: "sensor.printer",
  guestWifiDevices: "sensor.guest_wifi_devices",

  // Rezsikövető: a háztartás befizetendő számlái (a főoldal Számla chipje és a Számlák ablak)
  billsDue: "sensor.bills_due",

  // Emlékeztetők (a Jarvisnak bemondottak is ide kerülnek) és az Echo időzítői
  reminders: "todo.reminders",
  echoTimers: "timer_list.house_echo_timers",

  // Értesítések: a jelzések forrásai és megjelenésük ideje
  notificationTimes: "sensor.notification_times",
  missedRings: "sensor.missed_rings",
  missedRingsAck: "input_button.missed_rings_ack",
  vacuumFault: "binary_sensor.unit_8",
  waterLeak: "binary_sensor.water_leak",
  waterLeakLaundry: "binary_sensor.water_leak_laundry",
  waterLeakBath: "binary_sensor.water_leak_bath",
  lowBatteries: "sensor.low_batteries",
  trashSelective: "sensor.trash_selective",
  trashSelectiveAck: "input_boolean.trash_selective_ack",
  trashCommunal: "sensor.trash_communal",
  trashCommunalAck: "input_boolean.trash_communal_ack",

  // A napi napló további forrásai
  doorbellRing: "binary_sensor.doorbell_ring",
  alarm: "alarm_control_panel.alarm",
  washerRunning: "binary_sensor.mosokonyha_switch_running",
  dryerRunning: "binary_sensor.mosokonyha_switch_2_running",

  // Biztonsági mentés
  backupLast: "sensor.backup_last",
  backupAttempt: "sensor.backup_attempt",
  backupNext: "sensor.backup_next",
  backupSize: "sensor.backup_size",
  backupState: "sensor.backup_state",
});
