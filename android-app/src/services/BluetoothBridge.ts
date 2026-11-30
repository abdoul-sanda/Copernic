import RNBluetoothClassic, { BluetoothDevice } from 'react-native-bluetooth-classic';

export interface PairingConfig {
  ip: string;
  port: number;
  ws_url: string;
  bt_mac: string;
  bt_channel: number;
  token: string;
}

export class BluetoothBridge {
  private device: BluetoothDevice | null = null;
  private onMessage: (msg: Record<string, unknown>) => void;

  constructor(onMessage: (msg: Record<string, unknown>) => void) {
    this.onMessage = onMessage;
  }

  async connect(btMac: string): Promise<boolean> {
    try {
      const enabled = await RNBluetoothClassic.isBluetoothEnabled();
      if (!enabled) {
        await RNBluetoothClassic.requestBluetoothEnabled();
      }
      const device = await RNBluetoothClassic.connectToDevice(btMac, {
        delimiter: '\n',
      });
      this.device = device;
      device.onDataReceived((event) => {
        try {
          const parsed = JSON.parse(event.data);
          this.onMessage(parsed);
        } catch {
          // ignore non-json frames
        }
      });
      return true;
    } catch {
      return false;
    }
  }

  async sendCommand(payload: Record<string, unknown>): Promise<boolean> {
    if (!this.device) return false;
    try {
      await this.device.write(JSON.stringify(payload) + '\n');
      return true;
    } catch {
      return false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.device) {
      await this.device.disconnect();
      this.device = null;
    }
  }
}
