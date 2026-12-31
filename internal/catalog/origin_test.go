//go:build unit

package catalog_test

import (
	"encoding/json"
	"testing"

	"github.com/hpcsc/feature-compose/internal/catalog"
	"github.com/stretchr/testify/require"
	"go.yaml.in/yaml/v3"
)

func TestOrigin(t *testing.T) {
	fromGit := catalog.Origin{Name: "hpcsc", Source: "https://github.com/hpcsc/feature-compose", Commit: "11698de8beb416e4510f14ec1c758a80bc54d165", Date: "2026-12-01"}

	t.Run("version", func(t *testing.T) {
		t.Run("of a catalog from git is its short commit and the day of the commit", func(t *testing.T) {
			require.Equal(t, "hpcsc at 11698de, 1 December 2026", fromGit.Version())
		})

		t.Run("of a commit with no day is only the short commit", func(t *testing.T) {
			require.Equal(t, "hpcsc at 11698de", catalog.Origin{Name: "hpcsc", Commit: fromGit.Commit}.Version())
		})

		t.Run("of a local folder says so", func(t *testing.T) {
			require.Equal(t, "team, a local folder", catalog.Origin{Name: "team", Source: "/srv/catalog"}.Version())
		})
	})

	t.Run("the day of the commit is in no file and in no output of show", func(t *testing.T) {
		asYAML, err := yaml.Marshal(fromGit)
		require.NoError(t, err)
		asJSON, err := json.Marshal(fromGit)
		require.NoError(t, err)

		require.NotContains(t, string(asYAML)+string(asJSON), "2026-12-01")
	})
}
