// Command mkres writes the Windows resources of the desktop app, as an object
// file Go links into the .exe: its icon (the game's app icon, icon.png, with
// rounded corners), a manifest (so Windows draws the window sharp on high-DPI
// screens) and its name and version for the file's properties and Task
// Manager. scripts/build-exe.mjs runs it before building:
//
//	go run ./cmd/mkres <version> <output.syso>
package main

import (
	"bytes"
	_ "embed"
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"regexp"
	"strconv"

	"github.com/tc-hib/winres"
	"github.com/tc-hib/winres/version"
	"golang.org/x/image/vector"
)

const iconID = 1 // the window's icon too: see window_windows.go

// iconPNG is Last Z: Survival Shooter's app icon, 256x256, as its App Store
// and Google Play listings show it (the App Store's 1024px copy, scaled down).
//
//go:embed icon.png
var iconPNG []byte

func main() {
	if len(os.Args) != 3 {
		fmt.Fprintln(os.Stderr, "usage: mkres <version> <output.syso>")
		os.Exit(2)
	}
	if err := write(os.Args[1], os.Args[2]); err != nil {
		fmt.Fprintln(os.Stderr, "mkres:", err)
		os.Exit(1)
	}
}

func write(ver, out string) error {
	img, err := appIcon()
	if err != nil {
		return err
	}
	icon, err := winres.NewIconFromResizedImage(img, []int{256, 64, 48, 40, 32, 24, 20, 16})
	if err != nil {
		return err
	}
	rs := winres.ResourceSet{}
	if err := rs.SetIcon(winres.ID(iconID), icon); err != nil {
		return err
	}
	rs.SetManifest(winres.AppManifest{
		Description:         "Last Z Simulator",
		Compatibility:       winres.Win10AndAbove,
		ExecutionLevel:      winres.AsInvoker,
		DPIAwareness:        winres.DPIPerMonitorV2,
		UseCommonControlsV6: true,
	})
	// "2026-12-31-f76b877" -> 2026.12.31.0 (Windows wants four numbers).
	num := "0.0.0.0"
	if m := regexp.MustCompile(`^(\d{4})-(\d{2})-(\d{2})`).FindStringSubmatch(ver); m != nil {
		num = fmt.Sprintf("%s.%d.%d.0", m[1], atoi(m[2]), atoi(m[3]))
	}
	vi := version.Info{}
	vi.SetFileVersion(num)
	vi.SetProductVersion(num)
	for k, v := range map[string]string{
		version.ProductName:      "Last Z Simulator",
		version.FileDescription:  "Last Z Simulator",
		version.OriginalFilename: "LastZSimulator.exe",
		version.Comments:         "A companion app for Last Z: Survival Shooter. Not affiliated with the game's makers.",
	} {
		if err := vi.Set(version.LangDefault, k, v); err != nil {
			return err
		}
	}
	rs.SetVersionInfo(vi)
	f, err := os.Create(out)
	if err != nil {
		return err
	}
	if err := rs.WriteObject(f, winres.ArchI386); err != nil {
		f.Close()
		return err
	}
	return f.Close()
}

func atoi(s string) int { n, _ := strconv.Atoi(s); return n }

// appIcon is the game's icon as a rounded square: corners clear, edges smooth.
func appIcon() (image.Image, error) {
	src, err := png.Decode(bytes.NewReader(iconPNG))
	if err != nil {
		return nil, fmt.Errorf("icon.png: %w", err)
	}
	b := src.Bounds()
	size := b.Dx()
	if size != b.Dy() || size < 64 {
		return nil, fmt.Errorf("icon.png is %dx%d, want a square of 64px or more", b.Dx(), b.Dy())
	}
	s := float32(size)
	const c = 0.18 // corner radius, as a share of the side
	mask := vector.NewRasterizer(size, size)
	mask.MoveTo(c*s, 0)
	mask.LineTo((1-c)*s, 0)
	mask.QuadTo(s, 0, s, c*s)
	mask.LineTo(s, (1-c)*s)
	mask.QuadTo(s, s, (1-c)*s, s)
	mask.LineTo(c*s, s)
	mask.QuadTo(0, s, 0, (1-c)*s)
	mask.LineTo(0, c*s)
	mask.QuadTo(0, 0, c*s, 0)
	mask.ClosePath()
	alpha := image.NewAlpha(image.Rect(0, 0, size, size))
	mask.Draw(alpha, alpha.Bounds(), image.Opaque, image.Point{})
	out := image.NewNRGBA(image.Rect(0, 0, size, size))
	draw.DrawMask(out, out.Bounds(), src, b.Min, alpha, image.Point{}, draw.Src)
	return out, nil
}
