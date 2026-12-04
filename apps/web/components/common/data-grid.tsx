'use client';

import React, { useMemo, useRef } from 'react';
import DxDataGrid, {
  Column,
  ColumnChooser,
  ColumnChooserSearch,
  ColumnFixing,
  Export,
  FilterPanel,
  FilterRow,
  Grouping,
  GroupPanel,
  HeaderFilter,
  LoadPanel,
  Lookup,
  Pager,
  Paging,
  Scrolling,
  SearchPanel,
  Selection,
  Sorting,
  Summary,
  Toolbar,
  Item as ToolbarItem,
  TotalItem,
  type DataGridRef,
} from 'devextreme-react/data-grid';
import type { ExportingEvent } from 'devextreme/ui/data_grid';
import { GridActionMenu, type GridAction } from './grid-action-menu';

/**
 * Native DevExtreme DataGrid Wrapper (`devextreme-react/data-grid` v26.1.7).
 * Maximizes built-in DevExtreme capabilities:
 *  Toolbar (GroupPanel, Custom Slot, Reset, Refresh, Native Export, ColumnChooser, SearchPanel) ·
 *  FilterRow + Lookup · HeaderFilter with Search · FilterPanel · Multi-Column Sorting ·
 *  Column Reordering, Resizing & Fixing · Grouping · Summary Totals · Row Selection · Pager.
 */
export type GridValue = string | number | boolean | null | undefined;

export interface ColumnFilterValue {
  text?: string;
  selected?: string[];
}

export interface GridColumn<T> {
  id: string;
  header: string;
  accessor?: (row: T) => GridValue;
  cell?: (row: T) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  minWidth?: number;
  width?: number;
  hidden?: boolean;
  sortable?: boolean;
  filterable?: boolean;
  filterOptions?: Array<{ label: string; value: string }>;
  groupable?: boolean;
  headerFilter?: boolean;
  summary?: 'count' | 'sum' | ((rows: T[]) => React.ReactNode);
  exportable?: boolean;
}

export interface ServerPaginationConfig {
  total: number;
  pageIndex: number;
  pageSize: number;
  onPageChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
}

export interface DataGridProps<T> {
  data: T[];
  columns: GridColumn<T>[];
  rowKey: (row: T) => string;
  title?: string;
  subtitle?: string;
  searchPlaceholder?: string;
  pageSize?: number;
  pageSizes?: number[];
  loading?: boolean;
  selectable?: boolean;
  actions?: (row: T) => Array<GridAction | null | false | undefined>;
  actionsHeader?: string;
  onRefresh?: () => void;
  toolbar?: React.ReactNode;
  exportFileName?: string;
  emptyMessage?: string;
  showFilterRow?: boolean;
  showBorders?: boolean;
  showColumnLines?: boolean;
  striped?: boolean;
  compact?: boolean;
  maxHeight?: string;
  enableGrouping?: boolean;
  allowExport?: boolean;
  serverPagination?: ServerPaginationConfig;
  rowClassName?: (row: T) => string | undefined;
  onSelectionChange?: (rows: T[]) => void;
  footer?: React.ReactNode;
}

type KeyedRow<T> = T & { __dxKey: string };

export function DataGrid<T extends object>({
  data,
  columns,
  rowKey,
  title,
  subtitle,
  searchPlaceholder = 'Search across all columns...',
  pageSize: initialPageSize = 15,
  pageSizes = [10, 15, 25, 50, 100],
  loading = false,
  selectable = false,
  actions,
  actionsHeader = 'Actions',
  onRefresh,
  toolbar,
  exportFileName = 'omniclaim-export',
  emptyMessage = 'No records match the current filters.',
  showFilterRow = true,
  showBorders = true,
  showColumnLines = true,
  striped = true,
  compact = false,
  maxHeight,
  enableGrouping = true,
  allowExport = true,
  serverPagination,
  rowClassName,
  onSelectionChange,
  footer,
}: DataGridProps<T>) {
  const dxGridRef = useRef<DataGridRef<KeyedRow<T>, string>>(null);

  const keyedData = useMemo<KeyedRow<T>[]>(
    () => data.map((row) => ({ ...row, __dxKey: rowKey(row) })),
    [data, rowKey]
  );

  const hasActions = useMemo(
    () => Boolean(actions && data.some((row) => actions(row).some(Boolean))),
    [actions, data]
  );

  const customSummaryCols = useMemo(
    () => columns.filter((c) => typeof c.summary === 'function'),
    [columns]
  );

  const nativeSummaryCols = useMemo(
    () => columns.filter((c) => c.summary === 'count' || c.summary === 'sum'),
    [columns]
  );

  const getCellPlainValue = (col: GridColumn<T>, row: T): GridValue => {
    if (col.accessor) return col.accessor(row);
    return (row as Record<string, unknown>)[col.id] as GridValue;
  };

  const handleNativeExporting = (e: ExportingEvent<KeyedRow<T>, string>) => {
    e.cancel = true;
    const instance = e.component;
    const visibleIds = new Set(
      instance
        .getVisibleColumns()
        .map((c) => c.name || c.dataField)
        .filter(Boolean)
    );
    const exportCols = columns.filter((c) => c.exportable !== false && visibleIds.has(c.id));

    let rowsToExport: T[] = data;
    if (e.selectedRowsOnly) {
      rowsToExport = instance.getSelectedRowsData() as T[];
    } else {
      const items = instance.getDataSource()?.items();
      if (Array.isArray(items) && items.length > 0) {
        const flat: T[] = [];
        const collect = (arr: any[]) => {
          for (const item of arr) {
            if (item && Array.isArray(item.items)) collect(item.items);
            else if (item) flat.push(item);
          }
        };
        collect(items);
        if (flat.length > 0) rowsToExport = flat;
      }
    }

    const dateTag = new Date().toISOString().slice(0, 10);
    if (e.format === 'csv') {
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = exportCols.map((c) => esc(c.header)).join(',');
      const lines = rowsToExport.map((r) => exportCols.map((c) => esc(getCellPlainValue(c, r))).join(','));
      const blob = new Blob(['\uFEFF' + [header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${exportFileName}-${dateTag}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const escHtml = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const ths = exportCols
      .map((c) => `<th style="background:#f1f5f9;font-weight:bold;border:1px solid #cbd5e1;padding:6px">${escHtml(c.header)}</th>`)
      .join('');
    const trs = rowsToExport
      .map(
        (r) =>
          `<tr>${exportCols
            .map((c) => `<td style="border:1px solid #cbd5e1;padding:5px">${escHtml(getCellPlainValue(c, r))}</td>`)
            .join('')}</tr>`
      )
      .join('');
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8" /></head><body><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFileName}-${dateTag}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetGrid = () => {
    const instance = dxGridRef.current?.instance();
    if (instance) {
      instance.clearFilter();
      instance.clearGrouping();
      instance.clearSorting();
    }
    if (serverPagination?.onSearchChange) {
      serverPagination.onSearchChange('');
    }
  };

  const serverTotal = serverPagination?.total ?? 0;
  const serverPageSize = serverPagination?.pageSize ?? initialPageSize;
  const serverPageIndex = serverPagination?.pageIndex ?? 0;
  const serverPageCount = Math.max(1, Math.ceil(serverTotal / Math.max(1, serverPageSize)));
  const serverFirstItem = serverTotal === 0 ? 0 : serverPageIndex * serverPageSize + 1;
  const serverLastItem = Math.min(serverTotal, (serverPageIndex + 1) * serverPageSize);
  const serverPageButtons = useMemo(() => {
    const start = Math.max(0, Math.min(serverPageIndex - 2, serverPageCount - 5));
    const end = Math.min(serverPageCount, start + 5);
    return Array.from({ length: Math.max(0, end - start) }, (_, i) => start + i);
  }, [serverPageCount, serverPageIndex]);

  const parsedHeight = maxHeight && maxHeight !== 'none' ? maxHeight : undefined;

  return (
    <div
      className={`rounded-xl bg-card shadow-sm ${showBorders ? 'border border-border' : ''}`}
      data-datagrid="true"
      data-devextreme="true"
    >
      {(title || subtitle) && (
        <div className="border-b border-border px-4 py-3">
          {title && <h3 className="text-sm font-semibold text-foreground">{title}</h3>}
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      )}

      <div className={`dx-omniclaim-wrapper ${compact ? 'dx-omniclaim-compact' : ''} p-2.5`}>
        <DxDataGrid<KeyedRow<T>, string>
          ref={dxGridRef}
          dataSource={keyedData}
          keyExpr="__dxKey"
          showBorders={showBorders}
          showColumnLines={showColumnLines}
          showRowLines={true}
          rowAlternationEnabled={striped}
          hoverStateEnabled={true}
          allowColumnReordering={true}
          allowColumnResizing={true}
          columnResizingMode="widget"
          columnAutoWidth={false}
          columnMinWidth={90}
          wordWrapEnabled={true}
          noDataText={emptyMessage}
          height={parsedHeight}
          onExporting={handleNativeExporting}
          onSelectionChanged={(e) => {
            const rows = (e.selectedRowsData ?? []) as T[];
            onSelectionChange?.(rows);
          }}
          onRowPrepared={(e) => {
            if (e.rowType === 'data' && rowClassName && e.data) {
              const cls = rowClassName(e.data);
              if (cls) e.rowElement.classList.add(...cls.split(/\s+/).filter(Boolean));
            }
          }}
        >
          <LoadPanel enabled={loading} showPane={true} text="Loading..." />
          <Sorting mode="multiple" />
          <ColumnFixing enabled={true} />
          <FilterRow visible={showFilterRow} />
          <HeaderFilter visible={true} search={{ enabled: true }} />
          <FilterPanel visible={true} />
          <SearchPanel
            visible={!serverPagination}
            width={250}
            placeholder={searchPlaceholder}
            text={serverPagination?.searchValue}
          />
          <GroupPanel visible={enableGrouping} emptyPanelText="Drag a column header here to group by that column" />
          <Grouping autoExpandAll={true} contextMenuEnabled={true} />
          <ColumnChooser enabled={true} mode="select">
            <ColumnChooserSearch enabled={true} />
          </ColumnChooser>
          <Export enabled={allowExport} formats={['xlsx', 'csv']} allowExportSelectedData={selectable} />
          <Scrolling mode="standard" />

          <Toolbar>
            <ToolbarItem name="groupPanel" location="before" />
            {toolbar && (
              <ToolbarItem location="after" render={() => <div className="flex items-center gap-2">{toolbar}</div>} />
            )}
            <ToolbarItem
              location="after"
              widget="dxButton"
              options={{
                icon: 'revert',
                hint: 'Reset filters, sorting & grouping',
                onClick: handleResetGrid,
              }}
            />
            {onRefresh && (
              <ToolbarItem
                location="after"
                widget="dxButton"
                options={{
                  icon: 'refresh',
                  hint: 'Refresh data',
                  disabled: loading,
                  onClick: onRefresh,
                }}
              />
            )}
            {allowExport && <ToolbarItem name="exportButton" location="after" />}
            <ToolbarItem name="columnChooserButton" location="after" />
            {!serverPagination && <ToolbarItem name="searchPanel" location="after" />}
          </Toolbar>

          {selectable ? (
            <Selection mode="multiple" showCheckBoxesMode="always" />
          ) : (
            <Selection mode="none" />
          )}

          {!serverPagination ? (
            <>
              <Paging defaultPageSize={initialPageSize} />
              <Pager
                visible={true}
                allowedPageSizes={pageSizes}
                displayMode="full"
                showPageSizeSelector={true}
                showInfo={true}
                showNavigationButtons={true}
              />
            </>
          ) : (
            <Paging enabled={false} />
          )}

          {columns.map((col) => {
            const hasAccessor = typeof col.accessor === 'function';
            return (
              <Column
                key={col.id}
                name={col.id}
                dataField={hasAccessor ? undefined : col.id}
                caption={col.header}
                alignment={col.align ?? 'left'}
                minWidth={col.minWidth}
                width={col.width}
                visible={!col.hidden}
                allowSorting={col.sortable !== false}
                allowFiltering={col.filterable !== false}
                allowHeaderFiltering={col.headerFilter !== false && col.filterable !== false}
                allowGrouping={enableGrouping && col.groupable !== false && hasAccessor}
                allowExporting={col.exportable !== false}
                calculateCellValue={hasAccessor ? (row: KeyedRow<T>) => col.accessor!(row) : undefined}
                cellRender={col.cell ? ({ data: row }: { data: KeyedRow<T> }) => col.cell!(row) : undefined}
              >
                {col.filterOptions && col.filterOptions.length > 0 && (
                  <Lookup dataSource={col.filterOptions} valueExpr="value" displayExpr="label" />
                )}
              </Column>
            );
          })}

          {hasActions && (
            <Column
              name="__actions"
              caption={actionsHeader}
              alignment="center"
              allowSorting={false}
              allowFiltering={false}
              allowHeaderFiltering={false}
              allowGrouping={false}
              allowExporting={false}
              allowHiding={false}
              width={168}
              minWidth={155}
              cellRender={({ data: row }: { data: KeyedRow<T> }) => (
                <div className="flex justify-center">
                  <GridActionMenu actions={actions!(row)} />
                </div>
              )}
            />
          )}

          {nativeSummaryCols.length > 0 && (
            <Summary>
              {nativeSummaryCols.map((col) => (
                <TotalItem
                  key={`summary_${col.id}`}
                  column={col.id}
                  summaryType={col.summary === 'sum' ? 'sum' : 'count'}
                  displayFormat={col.summary === 'sum' ? 'Sum: {0}' : 'Count: {0}'}
                />
              ))}
            </Summary>
          )}
        </DxDataGrid>
      </div>

      {customSummaryCols.length > 0 && data.length > 0 && (
        <div className="flex flex-wrap items-center gap-6 border-t border-border bg-muted/30 px-4 py-2 text-xs">
          {customSummaryCols.map((col) => (
            <div key={`custom_sum_${col.id}`} className="flex items-center gap-2">
              <span className="font-medium text-muted-foreground">{col.header}:</span>
              <div>{typeof col.summary === 'function' ? col.summary(data) : null}</div>
            </div>
          ))}
        </div>
      )}

      {serverPagination && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>
              Showing <strong className="text-foreground">{serverFirstItem}</strong>–
              <strong className="text-foreground">{serverLastItem}</strong> of{' '}
              <strong className="text-foreground">{serverTotal}</strong>
            </span>
            <select
              value={serverPageSize}
              onChange={(e) => serverPagination.onPageSizeChange(Number(e.target.value))}
              className="rounded border border-border bg-background px-2 py-1 text-xs text-foreground"
            >
              {pageSizes.map((ps) => (
                <option key={ps} value={ps}>
                  {ps} / page
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={serverPageIndex <= 0}
              onClick={() => serverPagination.onPageChange(0)}
              className="rounded border border-border bg-background px-2 py-1 text-foreground hover:bg-muted disabled:opacity-40"
            >
              First
            </button>
            <button
              type="button"
              disabled={serverPageIndex <= 0}
              onClick={() => serverPagination.onPageChange(serverPageIndex - 1)}
              className="rounded border border-border bg-background px-2 py-1 text-foreground hover:bg-muted disabled:opacity-40"
            >
              Prev
            </button>
            {serverPageButtons.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => serverPagination.onPageChange(p)}
                className={`rounded border px-2.5 py-1 font-medium ${
                  p === serverPageIndex
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-foreground hover:bg-muted'
                }`}
              >
                {p + 1}
              </button>
            ))}
            <button
              type="button"
              disabled={serverPageIndex >= serverPageCount - 1}
              onClick={() => serverPagination.onPageChange(serverPageIndex + 1)}
              className="rounded border border-border bg-background px-2 py-1 text-foreground hover:bg-muted disabled:opacity-40"
            >
              Next
            </button>
            <button
              type="button"
              disabled={serverPageIndex >= serverPageCount - 1}
              onClick={() => serverPagination.onPageChange(serverPageCount - 1)}
              className="rounded border border-border bg-background px-2 py-1 text-foreground hover:bg-muted disabled:opacity-40"
            >
              Last
            </button>
          </div>
        </div>
      )}

      {footer && <div className="border-t border-border px-4 py-2 text-xs text-muted-foreground">{footer}</div>}
    </div>
  );
}

export default DataGrid;
