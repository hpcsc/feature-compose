package cmd

import (
	"context"
	"errors"

	"github.com/hpcsc/feature-compose/internal/catalog"
	"github.com/hpcsc/feature-compose/internal/form"
)

var _ form.Versions = catalogVersions{}

type catalogVersions struct {
	open registryOpener
	load func(context.Context) (catalog.Catalogs, error)
}

func (v catalogVersions) Newest(ctx context.Context, catalogName string) (string, error) {
	r, err := v.open()
	if err != nil {
		return "", err
	}
	return r.Newest(ctx, catalogName)
}

func (v catalogVersions) Sync(ctx context.Context, catalogNames []string) (form.Catalogs, error) {
	r, err := v.open()
	if err != nil {
		return nil, err
	}
	synced, err := r.Sync(ctx, catalogNames, catalog.NoSteps{})
	if err != nil {
		return nil, err
	}
	var failures []error
	for _, s := range synced {
		failures = append(failures, s.Err)
	}
	catalogs, err := v.load(ctx)
	if err != nil {
		return nil, errors.Join(append(failures, err)...)
	}
	return catalogs, errors.Join(failures...)
}
