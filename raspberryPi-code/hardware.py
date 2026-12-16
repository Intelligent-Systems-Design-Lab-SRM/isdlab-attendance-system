import time
import threading
import config

try:
    from gpiozero import Buzzer, LED, OutputDevice
    GPIO_AVAILABLE = True
except Exception:
    GPIO_AVAILABLE = False


class HardwareController:
    def __init__(self):
        self.enrollment_active = False
        self.is_online = False
        self._lock = threading.Lock()
        self._buzzer_lock = threading.Lock()

        if GPIO_AVAILABLE:
            self.green = LED(config.PIN_LED_GREEN)
            self.red = LED(config.PIN_LED_RED)
            self.yellow = LED(config.PIN_LED_YELLOW)
            self.buzzer = Buzzer(config.PIN_BUZZER)
            self.relay = OutputDevice(
                config.PIN_RELAY,
                active_high=config.RELAY_ACTIVE_HIGH,
                initial_value=False,
            )
        else:
            self.green = self.red = self.yellow = self.buzzer = self.relay = None

        threading.Thread(target=self._status_led_loop, daemon=True).start()

    def _status_led_loop(self):
        while True:
            if self.enrollment_active:
                self._set_yellow(True)
                time.sleep(0.2)
            elif not self.is_online:
                self._set_yellow(True)
                time.sleep(0.25)
                self._set_yellow(False)
                time.sleep(3.75)
            else:
                self._set_yellow(False)
                time.sleep(0.3)

    def _set_yellow(self, state: bool):
        if self.yellow:
            self.yellow.on() if state else self.yellow.off()

    def set_enrollment_mode(self, active: bool):
        self.enrollment_active = active
        self._set_yellow(active)
        print(f"[HW] Yellow LED -> {'ON (Enrollment Mode)' if active else 'OFF'}")

    def set_online_status(self, online: bool):
        self.is_online = online

    def _beep(self, count: int = 1):
        if not self.buzzer:
            return

        def _play():
            with self._buzzer_lock:
                for index in range(count):
                    self.buzzer.on()
                    time.sleep(0.12)
                    self.buzzer.off()
                    if index + 1 < count:
                        time.sleep(0.12)

        threading.Thread(target=_play, daemon=True).start()

    def grant_access(self, direction: str):
        def _pulse():
            with self._lock:
                print(f"[HW] GREEN LED ON + RELAY UNLOCKED ({direction})")
                self._beep()
                if self.green and self.relay:
                    self.green.on()
                    self.relay.on()
                time.sleep(config.RELAY_UNLOCK_SECONDS)
                if self.green and self.relay:
                    self.relay.off()
                    self.green.off()
        threading.Thread(target=_pulse, daemon=True).start()

    def deny_access(self):
        def _pulse():
            with self._lock:
                print("[HW] RED LED ON (Denied)")
                self._beep(count=2)
                if self.red:
                    self.red.on()
                time.sleep(2.0)
                if self.red:
                    self.red.off()
        threading.Thread(target=_pulse, daemon=True).start()

    def enrollment_success_blink(self):
        self.set_enrollment_mode(False)
        self._beep(count=3)
        if self.green:
            for _ in range(2):
                self.green.on()
                time.sleep(0.2)
                self.green.off()
                time.sleep(0.2)
