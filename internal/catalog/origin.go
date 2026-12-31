package catalog

import (
	"strings"
	"time"
)

type Origin struct {
	Name   string `json:"name" yaml:"name"`
	Source string `json:"source" yaml:"source"`
	Path   string `json:"path" yaml:"path,omitempty"`
	Ref    string `json:"ref" yaml:"ref,omitempty"`
	Commit string `json:"commit" yaml:"commit,omitempty"`
	// Date is the day of the commit, such as 2026-12-01. Only a person reads it, so no file holds it.
	Date string `json:"-" yaml:"-"`
}

func (o Origin) Version() string {
	if o.Commit == "" {
		return o.Name + ", a local folder"
	}
	version := o.Name + " at " + ShortCommit(o.Commit)
	if day, err := time.Parse(time.DateOnly, o.Date); err == nil {
		version += day.Format(", 2 January 2006")
	}
	return version
}

func (o Origin) fullName(name string) string {
	if o.Name == "" {
		return name
	}
	return o.Name + "/" + name
}

func SplitFullName(fullName string) (catalogName, name string) {
	catalogName, name, found := strings.Cut(fullName, "/")
	if !found {
		return "", fullName
	}
	return catalogName, name
}

func ShortCommit(commit string) string {
	return commit[:min(len(commit), 7)]
}
