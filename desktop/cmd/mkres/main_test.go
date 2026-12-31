package main

import (
	"image/color"
	"os"
	"path/filepath"
	"testing"
)

func TestAppIcon(t *testing.T) {
	img, err := appIcon()
	if err != nil {
		t.Fatal(err)
	}
	if b := img.Bounds(); b.Dx() != 256 || b.Dy() != 256 {
		t.Fatalf("icon is %v, want 256x256", b)
	}
	alpha := func(x, y int) uint8 { return color.NRGBAModel.Convert(img.At(x, y)).(color.NRGBA).A }
	for _, p := range [][2]int{{0, 0}, {255, 0}, {0, 255}, {255, 255}} {
		if a := alpha(p[0], p[1]); a != 0 {
			t.Errorf("corner %v has alpha %d, want clear", p, a)
		}
	}
	for _, p := range [][2]int{{128, 128}, {128, 0}, {0, 128}, {255, 128}, {128, 255}} {
		if a := alpha(p[0], p[1]); a != 255 {
			t.Errorf("pixel %v has alpha %d, want opaque", p, a)
		}
	}
	out := filepath.Join(t.TempDir(), "rsrc.syso")
	if err := write("2026-12-31-abc1234", out); err != nil {
		t.Fatal(err)
	}
	if st, err := os.Stat(out); err != nil || st.Size() < 50000 {
		t.Fatalf("resources: %v, %v", st, err)
	}
}
