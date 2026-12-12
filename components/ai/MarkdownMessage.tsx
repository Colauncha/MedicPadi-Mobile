import { ReactNode, useMemo, useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

import { useThemedStyles } from '@/hooks/useThemedStyle';
import {
  Block,
  Inline,
  parseMarkdown,
  splitUuids,
  UUID_SHORT_LENGTH,
} from '@/utils/markdown';

type MarkdownMessageProps = {
  content: string;
  /** Base text style (colour, size, line height) applied to every block. */
  textStyle?: StyleProp<TextStyle>;
};

const SAFE_LINK = /^(https?:|mailto:|tel:)/i;

const openLink = (url: string) => {
  if (!SAFE_LINK.test(url)) return;
  Linking.openURL(url).catch((error) =>
    console.warn('Failed to open link from AI reply:', error)
  );
};

const shortUuid = (value: string) =>
  `${value.slice(0, UUID_SHORT_LENGTH - 1)}…`;

export function MarkdownMessage({ content, textStyle }: MarkdownMessageProps) {
  const blocks = useMemo(() => parseMarkdown(content), [content]);

  const styles = useThemedStyles((theme) =>
    StyleSheet.create({
      root: {
        gap: theme.spacing.sm,
      },
      bold: {
        fontWeight: '700',
      },
      italic: {
        fontStyle: 'italic',
      },
      strike: {
        textDecorationLine: 'line-through',
      },
      inlineCode: {
        fontFamily: theme.typography.fonts?.mono,
        fontSize: theme.typography.sizes.sm,
        backgroundColor: theme.colors.background,
      },
      link: {
        color: theme.colors.primary.deep,
        textDecorationLine: 'underline',
      },
      uuid: {
        color: theme.colors.primary.deep,
        fontWeight: '600',
      },
      h1: {
        fontSize: theme.typography.sizes.lg,
        lineHeight: theme.typography.sizes.lg + 6,
        fontWeight: '700',
      },
      h2: {
        fontSize: theme.typography.sizes.base,
        lineHeight: theme.typography.sizes.base + 6,
        fontWeight: '700',
      },
      h3: {
        fontWeight: '700',
      },
      listItem: {
        flexDirection: 'row',
      },
      bullet: {
        width: 16,
      },
      number: {
        minWidth: 22,
      },
      listText: {
        flexShrink: 1,
      },
      codeBlock: {
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.background,
      },
      codeBlockContent: {
        padding: theme.spacing.md,
      },
      codeText: {
        fontFamily: theme.typography.fonts?.mono,
        fontSize: theme.typography.sizes.sm,
        lineHeight: 18,
      },
      quote: {
        paddingLeft: theme.spacing.md,
        borderLeftWidth: 3,
        borderLeftColor: theme.colors.primary.deep,
      },
      quoteText: {
        color: theme.colors.textSecondary,
      },
      hr: {
        height: StyleSheet.hairlineWidth,
        marginVertical: theme.spacing.xs,
        backgroundColor: theme.colors.border,
      },
      table: {
        borderTopWidth: 1,
        borderLeftWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.sm,
        overflow: 'hidden',
      },
      tableRow: {
        flexDirection: 'row',
      },
      tableHeaderRow: {
        backgroundColor: theme.colors.background,
      },
      tableStripedRow: {
        backgroundColor: theme.colors.surface,
      },
      tableCell: {
        padding: theme.spacing.sm,
        borderRightWidth: 1,
        borderBottomWidth: 1,
        borderColor: theme.colors.border,
      },
      tableCellText: {
        fontSize: theme.typography.sizes.sm,
        lineHeight: 18,
      },
    })
  );

  const renderInlines = (
    nodes: Inline[],
    keyPrefix: string,
    inLink = false
  ): ReactNode[] =>
    nodes.map((node, index) => {
      const key = `${keyPrefix}-${index}`;
      switch (node.type) {
        case 'text':
          return node.text;
        case 'uuid':
          return inLink ? (
            <Text key={key} style={styles.uuid}>
              {shortUuid(node.value)}
            </Text>
          ) : (
            <UuidText key={key} value={node.value} style={styles.uuid} />
          );
        case 'bold':
          return (
            <Text key={key} style={styles.bold}>
              {renderInlines(node.children, key, inLink)}
            </Text>
          );
        case 'italic':
          return (
            <Text key={key} style={styles.italic}>
              {renderInlines(node.children, key, inLink)}
            </Text>
          );
        case 'strike':
          return (
            <Text key={key} style={styles.strike}>
              {renderInlines(node.children, key, inLink)}
            </Text>
          );
        case 'code':
          return (
            <Text key={key} style={styles.inlineCode}>
              {renderInlines(splitUuids(node.text), key, inLink)}
            </Text>
          );
        case 'link':
          return (
            <Text
              key={key}
              style={styles.link}
              accessibilityRole="link"
              onPress={() => openLink(node.url)}
            >
              {renderInlines(node.children, key, true)}
            </Text>
          );
      }
    });

  const renderBlock = (block: Block, index: number) => {
    const key = `b${index}`;
    switch (block.type) {
      case 'heading': {
        const headingStyle =
          block.level === 1 ? styles.h1 : block.level === 2 ? styles.h2 : styles.h3;
        return (
          <Text key={key} style={[textStyle, headingStyle]} accessibilityRole="header">
            {renderInlines(block.children, key)}
          </Text>
        );
      }
      case 'paragraph':
        return (
          <Text key={key} style={textStyle}>
            {renderInlines(block.children, key)}
          </Text>
        );
      case 'list':
        return (
          <View key={key}>
            {block.items.map((item, itemIndex) => {
              const itemKey = `${key}-${itemIndex}`;
              return (
                <View
                  key={itemKey}
                  style={[styles.listItem, { paddingLeft: item.depth * 12 }]}
                >
                  <Text
                    style={[textStyle, item.ordered ? styles.number : styles.bullet]}
                  >
                    {item.ordered ? item.marker : item.depth % 2 ? '◦' : '•'}
                  </Text>
                  <Text style={[textStyle, styles.listText]}>
                    {renderInlines(item.children, itemKey)}
                  </Text>
                </View>
              );
            })}
          </View>
        );
      case 'code':
        return (
          <ScrollView
            key={key}
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.codeBlock}
            contentContainerStyle={styles.codeBlockContent}
          >
            <Text style={[textStyle, styles.codeText]}>
              {renderInlines(splitUuids(block.text), key)}
            </Text>
          </ScrollView>
        );
      case 'quote':
        return (
          <View key={key} style={styles.quote}>
            <Text style={[textStyle, styles.quoteText]}>
              {renderInlines(block.children, key)}
            </Text>
          </View>
        );
      case 'table': {
        const renderRow = (
          cells: Inline[][],
          rowKey: string,
          rowStyle: StyleProp<ViewStyle>,
          header = false
        ) => (
          <View key={rowKey} style={[styles.tableRow, rowStyle]}>
            {cells.map((cell, c) => (
              <View
                key={`${rowKey}-${c}`}
                style={[styles.tableCell, { width: block.colWidths[c] }]}
              >
                <Text
                  style={[
                    textStyle,
                    styles.tableCellText,
                    header && styles.bold,
                    { textAlign: block.align[c] },
                  ]}
                >
                  {renderInlines(cell, `${rowKey}-${c}`)}
                </Text>
              </View>
            ))}
          </View>
        );

        return (
          <ScrollView
            key={key}
            horizontal
            bounces={false}
            showsHorizontalScrollIndicator={false}
          >
            <View style={styles.table}>
              {renderRow(block.header, `${key}-h`, styles.tableHeaderRow, true)}
              {block.rows.map((row, r) =>
                renderRow(row, `${key}-${r}`, r % 2 ? styles.tableStripedRow : null)
              )}
            </View>
          </ScrollView>
        );
      }
      case 'hr':
        return <View key={key} style={styles.hr} />;
    }
  };

  return <View style={styles.root}>{blocks.map(renderBlock)}</View>;
}

function UuidText({ value, style }: { value: string; style: StyleProp<TextStyle> }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Text
      style={style}
      accessibilityRole="button"
      accessibilityHint={expanded ? 'Hides full ID' : 'Shows full ID'}
      onPress={() => setExpanded((current) => !current)}
    >
      {expanded ? value : shortUuid(value)}
    </Text>
  );
}

export default MarkdownMessage;
