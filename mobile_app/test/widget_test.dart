import 'package:flutter_test/flutter_test.dart';
import 'package:chronica_mobile/main.dart';

void main() {
  testWidgets('ChronicaApp renders splash title', (WidgetTester tester) async {
    await tester.pumpWidget(const ChronicaApp());
    expect(find.text('CHRONICA'), findsOneWidget);
  });
}
