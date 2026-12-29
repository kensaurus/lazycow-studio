"""A clip whose file is gone is not offered; a drive that is not plugged in is not the same as gone."""
from studio import library


def test_a_removed_file_is_not_offered_and_an_unplugged_drive_is_not_gone(tmp_path):
    (tmp_path / "Here.MP4").write_bytes(b"x")
    here, gone, unplugged = str(tmp_path / "here.mp4"), str(tmp_path / "old-cut.mp4"), str(tmp_path / "drive" / "clip.mp4")
    assert library.still_there([here, gone, unplugged]) == {here, unplugged}
