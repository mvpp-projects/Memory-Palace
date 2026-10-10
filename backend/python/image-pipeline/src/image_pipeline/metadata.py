import json
import math
import re
import shutil
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import ExifTags, Image

from .schemas import Location, Metadata


def _text(value):
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace").rstrip("\x00")
    return str(value).rstrip("\x00") if value is not None else None


def _degrees(values, reference):
    degrees = float(values[0]) + float(values[1]) / 60 + float(values[2]) / 3600
    return -degrees if _text(reference) in ("S", "W") else degrees


def _pillow_tags(image):
    exif = image.getexif()
    tags = {ExifTags.TAGS.get(k, str(k)): v for k, v in exif.items()}
    tags.update({ExifTags.TAGS.get(k, str(k)): v for k, v in exif.get_ifd(ExifTags.IFD.Exif).items()})
    gps = {ExifTags.GPSTAGS.get(k, str(k)): v for k, v in exif.get_ifd(ExifTags.IFD.GPSInfo).items()}
    if all(k in gps for k in ("GPSLatitude", "GPSLongitude", "GPSLatitudeRef", "GPSLongitudeRef")):
        tags["GPSLatitude"] = _degrees(gps["GPSLatitude"], gps["GPSLatitudeRef"])
        tags["GPSLongitude"] = _degrees(gps["GPSLongitude"], gps["GPSLongitudeRef"])
    return tags


def normalize(tags, *, width, height, format, extractor):
    result = Metadata(width=width, height=height, format=format, extractor=extractor,
                      camera_make=_text(tags.get("Make")), camera_model=_text(tags.get("Model")),
                      software=_text(tags.get("Software")), lens_make=_text(tags.get("LensMake")),
                      lens_model=_text(tags.get("LensModel")))
    try:
        orientation = int(tags["Orientation"])
        if 1 <= orientation <= 8:
            result.orientation = orientation
    except (KeyError, TypeError, ValueError):
        pass
    raw = _text(tags.get("DateTimeOriginal"))
    result.raw_capture_time = raw
    if raw:
        try:
            local = datetime.strptime(raw, "%Y:%m:%d %H:%M:%S")
            subseconds = _text(tags.get("SubSecTimeOriginal"))
            if subseconds and subseconds.isdigit():
                local = local.replace(microsecond=int(subseconds[:6].ljust(6, "0")))
            result.captured_at_local = local.isoformat()
            result.capture_time_source = "DateTimeOriginal"
            offset = _text(tags.get("OffsetTimeOriginal"))
            if offset:
                if not re.fullmatch(r"[+-]\d{2}:\d{2}", offset):
                    raise ValueError("Invalid timezone offset")
                hours, minutes = map(int, offset[1:].split(":"))
                if hours > 14 or minutes > 59 or (hours == 14 and minutes):
                    raise ValueError("Invalid timezone offset")
                delta = timedelta(hours=hours, minutes=minutes) * (-1 if offset[0] == "-" else 1)
                result.utc_offset = offset
                result.captured_at_utc = local.replace(tzinfo=timezone(delta)).astimezone(timezone.utc).isoformat()
            else:
                result.warnings.append("Capture timezone is unknown; UTC time was not inferred.")
        except (ValueError, OverflowError):
            result.warnings.append("Invalid EXIF capture time or timezone offset.")
    if "GPSLatitude" in tags and "GPSLongitude" in tags:
        try:
            lat, lon = float(tags["GPSLatitude"]), float(tags["GPSLongitude"])
            if not math.isfinite(lat) or not math.isfinite(lon):
                raise ValueError("Non-finite GPS")
            result.location = Location(latitude=lat, longitude=lon)
        except (TypeError, ValueError):
            result.warnings.append("Invalid GPS coordinates were ignored.")
    return result


def extract(path: Path, image: Image.Image, backend="auto") -> Metadata:
    executable = shutil.which("exiftool")
    fallback_warning = None
    if backend == "exiftool" and not executable:
        raise RuntimeError("ExifTool is not installed or is not on PATH")
    if backend != "pillow" and executable:
        try:
            process = subprocess.run(
                [executable, "-j", "-n", "-DateTimeOriginal", "-SubSecTimeOriginal", "-OffsetTimeOriginal",
                 "-GPSLatitude", "-GPSLongitude", "-Orientation", "-Make", "-Model",
                 "-Software", "-LensMake", "-LensModel", str(path.resolve())],
                capture_output=True, text=True, encoding="utf-8", timeout=20, check=True,
            )
            tags = json.loads(process.stdout)[0]
            if "Error" in tags:
                raise ValueError("ExifTool could not read metadata")
            return normalize(tags, width=image.width, height=image.height, format=image.format, extractor="exiftool")
        except (subprocess.SubprocessError, ValueError, IndexError):
            if backend == "exiftool":
                raise
            fallback_warning = "ExifTool failed; used Pillow fallback."
    result = normalize(_pillow_tags(image), width=image.width, height=image.height, format=image.format, extractor="pillow")
    if fallback_warning:
        result.warnings.append(fallback_warning)
    return result
