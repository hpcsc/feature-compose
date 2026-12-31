package form

type rowKind int

const (
	nameKind rowKind = iota
	starterKind
	catalogKind
	featuresKind
	optionKind
	writeKind
)

type row struct {
	kind    rowKind
	catalog string
	feature string
	option  string
}
