import sys
import time
from typing import Any, Dict, List

import psutil

_last_net = psutil.net_io_counters()
_last_net_ts = time.time()


def _read_gpu_stats() -> Dict[str, Any]:
    try:
        import GPUtil

        gpus = GPUtil.getGPUs()
        if gpus:
            g = gpus[0]
            return {
                "name": g.name,
                "load_percent": round(g.load * 100, 1),
                "vram_used_mb": round(g.memoryUsed, 0),
                "vram_total_mb": round(g.memoryTotal, 0),
                "temp_c": round(g.temperature, 1) if g.temperature is not None else None,
            }
    except Exception:
        pass
    return {
        "name": "Integrated / Standard Display",
        "load_percent": 0.0,
        "vram_used_mb": 0,
        "vram_total_mb": 0,
        "temp_c": None,
    }


def _read_temperatures() -> Dict[str, float]:
    temps: Dict[str, float] = {}
    if hasattr(psutil, "sensors_temperatures"):
        try:
            raw = psutil.sensors_temperatures() or {}
            for name, entries in raw.items():
                if entries:
                    temps[name] = round(entries[0].current, 1)
        except Exception:
            pass
    if sys.platform == "win32" and not temps:
        try:
            import wmi

            w = wmi.WMI(namespace=r"root\OpenHardwareMonitor")
            for sensor in w.Sensor():
                if sensor.SensorType == "Temperature":
                    temps[sensor.Name] = round(float(sensor.Value), 1)
        except Exception:
            pass
    return temps


def collect_telemetry() -> Dict[str, Any]:
    global _last_net, _last_net_ts

    now = time.time()
    dt = max(now - _last_net_ts, 0.2)
    net = psutil.net_io_counters()
    rx_kbps = round(((net.bytes_recv - _last_net.bytes_recv) * 8) / dt / 1000.0, 1)
    tx_kbps = round(((net.bytes_sent - _last_net.bytes_sent) * 8) / dt / 1000.0, 1)
    _last_net = net
    _last_net_ts = now

    vm = psutil.virtual_memory()
    cpu_pct = psutil.cpu_percent(interval=None)
    cpu_freq = psutil.cpu_freq()

    disks: List[Dict[str, Any]] = []
    for part in psutil.disk_partitions(all=False):
        try:
            usage = psutil.disk_usage(part.mountpoint)
            disks.append({
                "mount": part.mountpoint,
                "used_gb": round(usage.used / (1024 ** 3), 1),
                "total_gb": round(usage.total / (1024 ** 3), 1),
                "percent": usage.percent,
            })
        except Exception:
            continue

    battery_info = None
    try:
        bat = psutil.sensors_battery()
        if bat:
            battery_info = {
                "percent": round(bat.percent, 0),
                "plugged": bool(bat.power_plugged),
                "secs_left": bat.secsleft,
            }
    except Exception:
        pass

    gpu = _read_gpu_stats()
    temps = _read_temperatures()
    cpu_temp = temps.get("coretemp") or temps.get("CPU Package") or gpu.get("temp_c")

    return {
        "timestamp": now,
        "cpu": {
            "percent": round(cpu_pct, 1),
            "cores": psutil.cpu_count(logical=True),
            "freq_mhz": round(cpu_freq.current, 0) if cpu_freq else 0,
            "temp_c": cpu_temp,
        },
        "ram": {
            "used_gb": round(vm.used / (1024 ** 3), 2),
            "total_gb": round(vm.total / (1024 ** 3), 2),
            "percent": vm.percent,
        },
        "gpu": gpu,
        "temperatures": temps,
        "battery": battery_info,
        "disks": disks[:4],
        "network": {
            "rx_kbps": max(0.0, rx_kbps),
            "tx_kbps": max(0.0, tx_kbps),
        },
    }
