import time
from typing import Optional
import spidev
from gpiozero import DigitalOutputDevice


class MFRC522Single:
    """Lightweight SPI driver for one MFRC522 module on /dev/spidev0.<device>."""
    COMMAND_REG = 0x01
    COM_IRQ_REG = 0x04
    DIV_IRQ_REG = 0x05
    ERROR_REG = 0x06
    FIFO_DATA_REG = 0x09
    FIFO_LEVEL_REG = 0x0A
    CONTROL_REG = 0x0C
    BIT_FRAMING_REG = 0x0D
    MODE_REG = 0x11
    TX_CONTROL_REG = 0x14
    TX_ASK_REG = 0x15
    T_MODE_REG = 0x2A
    T_PRESCALER_REG = 0x2B
    T_RELOAD_REG_H = 0x2C
    T_RELOAD_REG_L = 0x2D

    PCD_IDLE = 0x00
    PCD_TRANSCEIVE = 0x0C
    PCD_RESETPHASE = 0x0F
    PICC_REQIDL = 0x26
    PICC_ANTICOLL = 0x93

    def __init__(self, bus: int, device: int, rst_pin: int):
        self.rst = DigitalOutputDevice(rst_pin, active_high=True, initial_value=True)
        self.spi = spidev.SpiDev()
        self.spi.open(bus, device)
        self.spi.max_speed_hz = 1000000
        self.PCD_Init()

    def _write(self, addr: int, val: int):
        self.spi.xfer2([(addr << 1) & 0x7E, val])

    def _read(self, addr: int) -> int:
        val = self.spi.xfer2([((addr << 1) & 0x7E) | 0x80, 0])
        return val[1]

    def _set_bit_mask(self, reg: int, mask: int):
        self._write(reg, self._read(reg) | mask)

    def _clear_bit_mask(self, reg: int, mask: int):
        self._write(reg, self._read(reg) & (~mask))

    def init_chip(self):
        self.rst.off()
        time.sleep(0.01)
        self.rst.on()
        time.sleep(0.01)
        self._write(self.COMMAND_REG, self.PCD_RESETPHASE)
        self._write(self.T_MODE_REG, 0x8D)
        self._write(self.T_PRESCALER_REG, 0x3E)
        self._write(self.T_RELOAD_REG_L, 30)
        self._write(self.T_RELOAD_REG_H, 0)
        self._write(self.TX_ASK_REG, 0x40)
        self._write(self.MODE_REG, 0x3D)
        if not (self._read(self.TX_CONTROL_REG) & 0x03):
            self._set_bit_mask(self.TX_CONTROL_REG, 0x03)

    def PCD_Init(self):
        self.init_chip()

    def _to_card(self, command: int, send_data: list):
        back_data = []
        back_len = 0
        irq_en = 0x77
        wait_irq = 0x30

        self._write(self.COM_IRQ_REG, 0x7F)
        self._set_bit_mask(self.FIFO_LEVEL_REG, 0x80)
        self._write(self.COMMAND_REG, self.PCD_IDLE)

        for byte in send_data:
            self._write(self.FIFO_DATA_REG, byte)

        self._write(self.COMMAND_REG, command)
        if command == self.PCD_TRANSCEIVE:
            self._set_bit_mask(self.BIT_FRAMING_REG, 0x80)

        i = 200
        while True:
            n = self._read(self.COM_IRQ_REG)
            i -= 1
            if not ((i != 0) and not (n & 0x01) and not (n & wait_irq)):
                break

        self._clear_bit_mask(self.BIT_FRAMING_REG, 0x80)
        if i != 0 and not (self._read(self.ERROR_REG) & 0x1B):
            if n & irq_en & 0x01:
                return False, [], 0
            if command == self.PCD_TRANSCEIVE:
                n = self._read(self.FIFO_LEVEL_REG)
                last_bits = self._read(self.CONTROL_REG) & 0x07
                back_len = (n - 1) * 8 + last_bits if last_bits != 0 else n * 8
                n = max(1, min(n, 16))
                for _ in range(n):
                    back_data.append(self._read(self.FIFO_DATA_REG))
            return True, back_data, back_len
        return False, [], 0

    def poll_uid(self) -> Optional[str]:
        """Non-blocking single poll. Returns uppercase hex UID (e.g. 'A4F19C02') or None."""
        self._write(self.BIT_FRAMING_REG, 0x07)
        ok, _, back_bits = self._to_card(self.PCD_TRANSCEIVE, [self.PICC_REQIDL])
        if not ok or back_bits != 0x10:
            return None

        self._write(self.BIT_FRAMING_REG, 0x00)
        ok, uid_bytes, _ = self._to_card(self.PCD_TRANSCEIVE, [self.PICC_ANTICOLL, 0x20])
        if ok and len(uid_bytes) >= 4:
            return "".join(f"{b:02X}" for b in uid_bytes[:4])
        return None
