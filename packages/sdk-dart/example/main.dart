import 'package:railor/railor.dart';

Future<void> main() async {
  final railor = Railor(apiKey: 'rail_test_...');
  final result = await railor.prices.check(
    sourceCurrency: 'USD',
    destinationCurrency: 'INR',
    destinationCountry: 'IN',
    amount: 1000,
  );
  print(result['data']);
  railor.close();
}
