import pytest

from image_pipeline.schemas import PersonAttributes
from image_pipeline.vision import validated_generation


VALID = '''{"clothing":null,"accessories":[],"posture":null,"activity":null,
"apparent_build":null,"visibility":"unclear","uncertainties":[],
"face":{"visibility":"too_small_or_blurry"}}'''


def test_truncated_json_retries_once():
    attempts = []
    def generate(attempt):
        attempts.append(attempt)
        return '{"accessories":[' if attempt == 0 else VALID
    result = validated_generation(generate, PersonAttributes)
    assert attempts == [0, 1]
    assert result.face.visibility == "too_small_or_blurry"
    assert result.face.eyes is None


def test_invalid_output_does_not_loop_forever():
    attempts = []
    def generate(attempt):
        attempts.append(attempt)
        return '{}'
    with pytest.raises(ValueError):
        validated_generation(generate, PersonAttributes)
    assert attempts == [0, 1]


def test_valid_output_does_not_retry():
    attempts = []
    def generate(attempt):
        attempts.append(attempt)
        return '```json\n' + VALID + '\n```'
    validated_generation(generate, PersonAttributes)
    assert attempts == [0]
